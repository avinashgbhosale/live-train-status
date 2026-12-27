from datetime import datetime

import pytest

from app import main
from app.journeys import due_journeys, live_times
from app.railyatri import RailYatriClient, UpstreamError
from app.status import IST, build_status
from tests.test_api import api, load_run, upstream  # noqa: F401

NOW = datetime(2026, 12, 27, 4, 30, tzinfo=IST)


def journey(start, end, **changes):
    return {
        "number": "12951",
        "from": {"code": start, "name": start},
        "to": {"code": end, "name": end},
        "departs": "2026-12-27T04:00+05:30",
        "start_date": "2026-12-26",
        **changes,
    }


@pytest.fixture
def run():
    return build_status(load_run("running"), NOW)


@pytest.mark.parametrize(
    ("changes", "due"),
    [
        ({}, True),
        ({"departs": "2026-12-26T20:30+05:30"}, True),
        ({"departs": "2026-12-26T20:29+05:30"}, False),
        ({"departs": "2026-12-27T07:30+05:30"}, True),
        ({"departs": "2026-12-27T07:31+05:30"}, False),
        ({"start_date": None}, False),
        ({"start_date": "2026-12-22"}, False),
    ],
)
def test_due_journeys(changes, due):
    assert bool(due_journeys([journey("KOTA", "NDLS", **changes)], NOW)) == due


def test_live_times_after_the_train_has_left(run):
    first = run["stops"][0]["code"]
    live = live_times(run, journey(first, "NDLS"))
    assert (live["state"], live["expected_arrival"]) == ("left", None)


def test_live_times_before_the_train_arrives(run):
    code = run["next_stop"]["code"]
    live = live_times(run, journey(code, "NDLS"))
    assert live["state"] == "expected"
    assert live["expected_arrival"] == run["stops"][-1]["actual_arrival"]


def test_live_times_when_the_destination_is_missed(run):
    kota, delhi = run["stops"][-2:]
    kota["status"], delhi["status"] = "upcoming", "skipped"
    live = live_times(run, journey("KOTA", "NDLS"))
    assert (live["state"], live["expected_arrival"]) == ("diverted", None)


def test_live_times_need_a_run_that_calls_here(run):
    assert live_times(run, journey("XYZ", "NDLS")) is None
    assert live_times({**run, "state": "not_running"}, journey("KOTA", "NDLS")) is None


def test_live_trains_between(api, upstream):  # noqa: F811
    reply = api.get("/api/trains-between/live?from=PUNE&to=CSMT")
    assert reply.json() == {"date": "2026-12-27", "trains": {}, "yesterday": [], "unchecked": 0}
    checked = {
        url.path[-5:]
        for url in (call.url for call in upstream["calls"])
        if "live-train" in url.path
    }
    assert checked == {"22193", "18519", "12298"}
    calls = len(upstream["calls"])
    api.get("/api/trains-between/live?from=pune&to=csmt")
    assert len(upstream["calls"]) == calls


def test_live_trains_between_checks_the_stations(api):  # noqa: F811
    assert api.get("/api/trains-between/live?from=PUNE&to=pune").status_code == 422
    assert api.get("/api/trains-between/live?from=PUNE&to=NOPE").status_code == 404


@pytest.mark.parametrize(
    ("changes", "listed"),
    [
        ({}, ["2026-12-26T21:00+05:30"]),
        ({"expected_departure": "2026-12-27T03:29+05:30"}, []),
        ({"state": "left"}, []),
        ({"state": "planned"}, []),
    ],
)
def test_yesterdays_trains_are_listed_if_still_to_come(api, monkeypatch, changes, listed):  # noqa: F811
    live = {"state": "expected", "expected_departure": "2026-12-27T05:00+05:30"}
    live |= {"expected_arrival": None, **changes}
    monkeypatch.setattr(main, "live_times", lambda *_: live)
    reply = api.get("/api/trains-between/live?from=PUNE&to=CSMT").json()
    assert [train["departs"] for train in reply["yesterday"]] == listed
    assert reply["trains"].keys() == {"22193", "18519"}


def test_live_times_without_yesterdays_timetable(api, monkeypatch):  # noqa: F811
    get = RailYatriClient.journeys

    async def journeys(self, origin, destination, day):
        if day.day == 26:
            raise UpstreamError("No answer")
        return await get(self, origin, destination, day)

    monkeypatch.setattr(RailYatriClient, "journeys", journeys)
    monkeypatch.setattr(main, "live_times", lambda *_: {"state": "left"})
    reply = api.get("/api/trains-between/live?from=PUNE&to=CSMT").json()
    assert reply["yesterday"] is None
    assert reply["trains"].keys() == {"22193", "18519"}
