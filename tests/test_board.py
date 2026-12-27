from datetime import datetime

import httpx
import pytest

from app import main
from app.board import (
    LATE_WINDOW,
    board_row,
    due_calls,
    parse_calls,
    still_to_come,
    timetable_calls,
)
from app.status import IST, build_status
from tests.test_api import api, load_run, page, upstream  # noqa: F401


def row(name, arrives, departs, days):
    cells = [f'<a href="#">{name}</a>', arrives, departs, "-", days, "Book"]
    return f'<tr class="hide_list">{"".join(f"<td> {cell} </td>" for cell in cells)}</tr>'


def timetable_row(**changes):
    row = {"train_number": "12951", "from": "MMCT", "to": "NDLS", "from_std": "17:00"}
    return {**row, "duration_min": 932, **changes}


def at(hour, minute=0, day=27):
    return datetime(2026, 12, day, hour, minute, tzinfo=IST)


@pytest.fixture
def station(api, upstream, monkeypatch):  # noqa: F811
    """The board at New Delhi at 07:00, where 12951 is due at 08:32."""

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return at(7).astimezone(tz)

    monkeypatch.setattr(main, "datetime", Clock)
    upstream["rows"] = [row("RAJDHANI (12951)", "08:32", "ENDS", "S, M")]
    runs = {"0": "not_started", "1": "running", "2": "arrived"}

    def respond(request):
        if request.url.host == "api.railyatri.in":
            items = [{"station_code": "NDLS", "station_name": "NEW DELHI"}]
            return httpx.Response(200, json={"items": items})
        if "/stations/" in request.url.path:
            rows = upstream["rows"]
            if rows is None:
                return httpx.Response(302, headers={"location": "https://www.railyatri.in/trains"})
            return httpx.Response(200, text="".join(rows)) if rows else httpx.Response(404)
        if request.url.path == "/trains":
            return httpx.Response(200, text="Trains between stations")
        if request.url.host == "trainticketapi.railyatri.in":
            asked = request.url.params
            leaves = (asked["from"], asked["to"], asked["dateOfJourney"])
            found = [timetable_row()] if leaves == ("MMCT", "NDLS", "26-12-2026") else []
            return httpx.Response(200, json={"train_between_stations": found})
        if not request.url.path.endswith("/12951"):
            return httpx.Response(500)
        return page(load_run(runs[request.url.params["start_day"]]))

    upstream["respond"] = respond
    return lambda: api.get("/api/stations/ndls/board")


def test_board_uses_the_run_due_at_this_station(station, upstream):  # noqa: F811
    board = station().json()
    assert board["station"] == {"code": "NDLS", "name": "New Delhi"}
    assert [(t["number"], t["start_date"], t["state"]) for t in board["trains"]] == [
        ("12951", "2026-12-26", "expected")
    ]
    assert board["trains"][0]["arrival"] == "2026-12-27T08:32+05:30"
    calls = len(upstream["calls"])
    station()
    assert len(upstream["calls"]) == calls


def test_board_counts_trains_it_could_not_check(station, upstream):  # noqa: F811
    upstream["rows"].append(row("OTHER (12952)", "08:00", "08:05", ""))
    board = station().json()
    assert (len(board["trains"]), board["unchecked"]) == (1, 1)


def test_board_fails_when_no_train_can_be_checked(station, upstream):  # noqa: F811
    upstream["rows"] = [row("OTHER (12952)", "08:00", "08:05", "")]
    assert station().status_code == 502


def test_late_trains_are_the_ones_still_to_come(station, api, upstream, monkeypatch):  # noqa: F811
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return at(9, 25).astimezone(tz)

    monkeypatch.setattr(main, "datetime", Clock)
    late = api.get("/api/stations/ndls/late").json()
    assert (late["station"]["code"], late["trains"], late["unchecked"]) == ("NDLS", [], 0)
    run = load_run("running")
    monkeypatch.setattr(main, "build_status", lambda *_: build_status(run, at(7)))
    upstream["rows"] = [row("RAJDHANI (12951)", "08:32", "ENDS", "S, M")]
    api.app.state.client._cache.clear()
    [train] = api.get("/api/stations/ndls/late").json()["trains"]
    assert (train["number"], train["start_date"]) == ("12951", "2026-12-26")


@pytest.mark.parametrize(
    ("changes", "kept"),
    [
        ({}, True),
        ({"expected_departure": "2026-12-27T06:00+05:30"}, True),
        ({"expected_departure": "2026-12-27T05:59+05:30"}, False),
        ({"expected_departure": None, "expected_arrival": "2026-12-27T07:30+05:30"}, True),
        ({"expected_departure": None}, False),
        ({"state": "at", "expected_departure": "2026-12-27T04:00+05:30"}, True),
        ({"state": "planned"}, False),
        ({"state": "cancelled"}, False),
        ({"state": "diverted"}, False),
    ],
)
def test_still_to_come(changes, kept):
    late = {
        "state": "expected",
        "expected_arrival": None,
        "expected_departure": "2026-12-27T09:00+05:30",
        **changes,
    }
    assert still_to_come(late, at(7)) == kept


@pytest.mark.parametrize(
    ("clock", "moment"),
    [
        ("23:00", at(23, day=26)),
        ("22:59", None),
        ("06:10", at(6, 10)),
        ("06:11", None),
    ],
)
def test_late_window(clock, moment):
    calls = parse_calls(row("X (12124)", clock, clock, ""))
    assert [due for _, due in due_calls(calls, at(7), LATE_WINDOW)] == ([moment] if moment else [])


@pytest.mark.parametrize("rows", [[], None], ids=["not found", "redirected"])
def test_station_without_a_page_uses_timetables(station, upstream, rows):  # noqa: F811
    assert station().json()["complete"] is True
    main.app.state.client._cache.clear()
    upstream["rows"] = rows
    board = station().json()
    assert board["complete"] is False
    assert [(t["number"], t["start_date"]) for t in board["trains"]] == [("12951", "2026-12-26")]


def test_timetable_calls_are_those_at_the_station_in_the_window():
    def times(leaves, **changes):
        return timetable_calls([timetable_row(**changes)], "NDLS", leaves.date(), at(7))

    assert times(at(0, day=26)) == {"12951": at(8, 32)}
    assert times(at(0)) == {}
    assert times(at(0), **{"from": "NDLS", "to": "CNB", "from_std": "08:10"}) == {
        "12951": at(8, 10)
    }
    assert times(at(0, day=26), to="NZM") == {}
    assert times(at(0, day=26), duration_min=None) == {}
    assert times(at(0, day=26), from_std=None) == {}


def test_calls_are_read_from_the_station_page():
    rows = row("A &amp; B Exp (12124)", "START", "07:15", "S, M") + row("Bad (1)", "x", "y", "")
    [call] = parse_calls(rows)
    assert (call["number"], call["name"], call["days"]) == ("12124", "A & B Exp", {"S", "M"})
    assert (call["clock"].hour, call["clock"].minute) == (7, 15)


@pytest.mark.parametrize(
    ("clock", "days", "now", "due"),
    [
        ("06:00", "S", at(7), [at(6)]),
        ("05:59", "S", at(7), []),
        ("09:01", "S", at(7), []),
        ("00:30", "M", at(23), [at(0, 30, day=28)]),
        ("23:30", "S", at(0, 15), [at(23, 30, day=26)]),
        ("08:00", "W", at(7), []),
        ("08:00", "", at(7), [at(8)]),
    ],
)
def test_due_calls(clock, days, now, due):
    calls = parse_calls(row("X (12124)", clock, clock, days))
    assert [moment for _, moment in due_calls(calls, now)] == due


@pytest.mark.parametrize(
    ("status", "stop", "state"),
    [
        ({}, {}, "expected"),
        ({}, {"status": "at"}, "at"),
        ({}, {"status": "skipped"}, "diverted"),
        ({}, {"delay": None}, "planned"),
        ({"stale": True}, {"status": "at"}, "planned"),
        ({"state": "cancelled"}, {"status": "planned"}, "cancelled"),
        ({"state": "not_running"}, {}, None),
        ({}, {"status": "departed"}, None),
    ],
)
def test_board_row_state(status, stop, state):
    run = build_status(load_run("running"), at(4, 30))
    result = board_row({**run, **status}, {**run["next_stop"], **stop})
    assert (result and result["state"]) == state
