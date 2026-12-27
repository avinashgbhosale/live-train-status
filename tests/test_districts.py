from datetime import datetime, timedelta

import httpx
import pytest

from app import main
from app.districts import (
    calls_in_district,
    days_since_start,
    is_inside,
    load_districts,
    place_train,
    planned_minutes,
)
from app.status import IST, build_status
from tests.test_api import api, load_run, page, upstream  # noqa: F401
from tests.test_board import row

NOW = datetime(2026, 12, 27, 4, 30, tzinfo=IST)
SQUARE = [[0, 0], [0, 4], [4, 4], [4, 0], [0, 0]]
ISLAND = [[8, 8], [8, 9], [9, 9], [9, 8], [8, 8]]


def running():
    return build_status(load_run("running"), NOW)


def around(point, size=0.1):
    lat, lng = point
    return [
        [
            [lat - size, lng - size],
            [lat - size, lng + size],
            [lat + size, lng + size],
            [lat + size, lng - size],
            [lat - size, lng - size],
        ]
    ]


@pytest.mark.parametrize(
    "point, inside", [([2, 2], True), ([5, 2], False), ([2, 5], False), ([8.5, 8.5], True)]
)
def test_is_inside(point, inside):
    assert is_inside(point, [SQUARE, ISLAND]) is inside


def test_every_district_has_stations_and_an_outline():
    districts = load_districts()
    assert len(districts) > 500
    for key, district in districts.items():
        assert district["stations"] and district["name"] and district["state"], key
        assert all(part[0] == part[-1] and len(part) > 3 for part in district["outline"]), key
    assert "PUNE" in districts["maharashtra-pune"]["stations"]
    assert is_inside([18.5286, 73.8743], districts["maharashtra-pune"]["outline"])


def test_a_moving_train_is_placed_by_its_report():
    status = running()
    train = place_train(status, {}, around(status["position"]["point"]), NOW)
    assert train["position"] == status["position"]
    assert train["delay"] == status["delay"]
    assert train["next_stop"]["code"] == status["next_stop"]["code"]
    # Its timetable says it is here, but its report says it is somewhere else.
    assert place_train(status, {"NDLS": 0}, [SQUARE], NOW) is None


@pytest.mark.parametrize(
    "changes",
    [
        {"updated_at": "2026-12-27T03:20:00+05:30"},
        {"next_stop": {"actual_arrival": None, "arrival": "2026-12-27T03:20+05:30"}},
        {"state": "not_started", "position": None, "delay": None, "updated_at": None},
    ],
)
def test_without_a_recent_report_the_timetable_decides(changes):
    status = {**running(), "start_date": "2026-12-26", "delay": 30, **changes}
    outline = around(running()["position"]["point"])
    late = status["delay"] or 0
    train = place_train(status, {"A": 1700 - late, "B": 1720 - late}, outline, NOW)
    assert (train["position"], train["delay"], train["next_stop"]) == (None, None, None)
    assert train["updated_at"] == status["updated_at"]
    assert place_train(status, {"A": 1720 - late, "B": 1800 - late}, outline, NOW) is None
    assert place_train(status, {}, outline, NOW) is None


def test_planned_minutes_leave_out_the_arrival_at_the_first_station():
    page = load_run("running")
    first = page["timeTableData"][0]["route"][0]
    planned = planned_minutes(page, NOW.date(), {"MMCT", "KOTA"})
    assert planned == {"MMCT": first["std_min"], "KOTA": 1635}


def test_suburban_trains_are_looked_up_for_a_shorter_time():
    def call(number, hours):
        clock = (NOW + timedelta(hours=hours)).time()
        return {"number": number, "clock": clock, "days": set()}

    calls = [call("12951", -4), call("90040", -4), call("12952", -9), call("90041", -2)]
    assert [number for number, _ in calls_in_district(calls, NOW)] == ["12951", "90041"]


@pytest.mark.parametrize("state", ["arrived", "cancelled", "not_running"])
def test_trains_that_are_not_moving_are_left_out(state):
    status = {**running(), "state": state}
    outline = around(status["position"]["point"])
    assert place_train(status, {"A": 1700, "B": 1720}, outline, NOW) is None


def test_days_since_start():
    calls = [("A", NOW), ("B", NOW + timedelta(days=1)), ("C", NOW)]
    assert days_since_start(calls, {"A": 1, "B": 2}, NOW.date()) == {1}


@pytest.fixture
def district(api, upstream, monkeypatch):  # noqa: F811
    """12951 is due at one of the two stations of a district around its reported position."""

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return NOW.astimezone(tz)

    monkeypatch.setattr(main, "datetime", Clock)
    place = {"name": "Kota", "state": "Rajasthan", "stations": ["KOTA", "NDLS"]}
    place["outline"] = around(running()["position"]["point"])
    monkeypatch.setattr(main, "load_districts", lambda: {"rajasthan-kota": place})
    upstream["asked"] = []

    def respond(request):
        path = request.url.path
        if "/stations/" in path:
            if path.endswith(upstream.get("broken", "none")):
                return httpx.Response(500)
            return httpx.Response(200, text=row("RAJDHANI (12951)", "03:15", "03:20", ""))
        upstream["asked"].append(request.url.params["start_day"])
        return upstream.get("status") or page(load_run("running"))

    upstream["respond"] = respond
    return lambda: api.get("/api/districts/rajasthan-kota/trains")


def test_trains_in_a_district(district, upstream):  # noqa: F811
    reply = district().json()
    assert [train["number"] for train in reply["trains"]] == ["12951"]
    assert (reply["unreported"], reply["unchecked"], reply["stations_unchecked"]) == ([], 0, 0)
    assert "1" in upstream["asked"]


def test_a_station_that_does_not_load_is_counted(district, upstream):  # noqa: F811
    upstream["broken"] = "kota"
    reply = district().json()
    assert len(reply["trains"]) == 1
    assert reply["stations_unchecked"] == 1


def test_districts_are_listed_without_outlines(district, api):  # noqa: F811
    assert api.get("/api/districts").json() == [
        {"id": "rajasthan-kota", "name": "Kota", "state": "Rajasthan"}
    ]
    assert "outline" in api.get("/api/districts/rajasthan-kota").json()
    assert api.get("/api/districts/nowhere").status_code == 404
    assert api.get("/api/districts/nowhere/trains").status_code == 404
