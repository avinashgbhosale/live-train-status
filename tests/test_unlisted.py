from datetime import date, datetime, timedelta

import httpx
import pytest

from app import main
from app.journeys import find_trip, may_call_on, trip_on
from app.railyatri import RailYatriClient, UpstreamError
from app.status import IST, build_status
from tests.test_api import api, load_run, page, upstream  # noqa: F401
from tests.test_board import row

NOW = datetime(2026, 12, 27, 4, 30, tzinfo=IST)
MUMBAI, DELHI = {"code": "MMCT", "name": "Mumbai"}, {"code": "NDLS", "name": "New Delhi"}


@pytest.fixture
def lists(api, upstream, monkeypatch):  # noqa: F811
    """12951 is on the train lists of both stations, but not in the timetable search."""

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return NOW.astimezone(tz)

    monkeypatch.setattr(main, "datetime", Clock)
    upstream["listed"] = []
    upstream["rows"] = [row("RAJDHANI (12951)", "START", "17:00", "")]

    def respond(request):
        host, path = request.url.host, request.url.path
        if host == "api.railyatri.in":
            items = [
                {"station_code": p["code"], "station_name": p["name"]} for p in (MUMBAI, DELHI)
            ]
            return httpx.Response(200, json={"items": items})
        if host == "trainticketapi.railyatri.in":
            return httpx.Response(200, json={"train_between_stations": upstream["listed"]})
        if "/stations/" in path:
            missing = path.endswith("ndls") and upstream.get("no page")
            return httpx.Response(404) if missing else httpx.Response(200, text=upstream["rows"][0])
        return upstream.get("status") or page(load_run("running"))

    upstream["respond"] = respond
    ask = "/api/trains-between/unlisted?from={}&to={}&date={}"
    return lambda a="MMCT", b="NDLS", day="2026-12-28": api.get(ask.format(a, b, day))


def test_a_train_the_search_leaves_out_is_found(lists):
    reply = lists().json()
    [train] = reply["trains"]
    assert (train["number"], train["departs"][:10], train["live"]) == ("12951", "2026-12-28", None)
    assert (train["from"], train["to"], train["start_date"]) == (MUMBAI, DELHI, "2026-12-28")
    assert reply["complete"] is True


def test_trains_the_other_way_are_left_out(lists):
    assert lists("NDLS", "MMCT").json()["trains"] == []


def test_listed_trains_are_not_looked_up(lists, upstream):  # noqa: F811
    upstream["listed"] = [{"train_number": "12951"}]
    assert lists().json()["trains"] == []
    assert not [r for r in upstream["calls"] if "live-train-status" in r.url.path]


def test_a_station_without_a_list_is_reported(lists, upstream):  # noqa: F811
    upstream["no page"] = True
    reply = lists().json()
    assert (reply["trains"], reply["complete"]) == ([], False)


def test_failed_lookups_are_an_error(lists, upstream):  # noqa: F811
    upstream["status"] = httpx.Response(500)
    assert lists().status_code == 502


def test_found_trains_are_kept_when_live_times_fail(lists, monkeypatch):
    async def fail(client, number, days_ago):
        raise UpstreamError("down")

    lists()
    monkeypatch.setattr(RailYatriClient, "status", fail)
    monkeypatch.setattr(main, "due_journeys", lambda trains, now: trains)
    reply = lists(day="2026-12-27").json()
    assert [train["live"] for train in reply["trains"]] == [None]
    assert reply["without_live"] == 1


def test_trip_follows_running_days_and_the_timetable():
    trip = find_trip(build_status(load_run("running"), NOW), [], "MMCT", "NDLS")
    monday = date(2026, 12, 28)
    assert trip_on(trip, monday, MUMBAI, DELHI)
    assert trip_on({**trip, "run_days": ["TUE"]}, monday, MUMBAI, DELHI) is None
    assert trip_on({**trip, "valid": [{"valid_to": "2026-12-27"}]}, monday, MUMBAI, DELHI) is None
    old = {**trip, "valid": [{"valid_from": "2018-11-28"}]}
    assert trip_on(old, monday, MUMBAI, DELHI)["old_timetable"] == 2018
    assert trip_on(trip, monday, MUMBAI, DELHI)["old_timetable"] is None
    next_day = {**trip, "run_days": ["SUN"], "after_start": timedelta(days=1, hours=2)}
    row = trip_on(next_day, monday, MUMBAI, DELHI)
    assert (row["departs"], row["start_date"]) == ("2026-12-28T02:00+05:30", "2026-12-27")


def test_station_list_letters_only_rule_out_a_day():
    monday = date(2026, 12, 28)
    assert [may_call_on({"days": days}, monday) for days in (set(), {"M"}, {"S"}, {"W"})] == [
        True,
        True,
        True,
        False,
    ]
