import json
from datetime import datetime
from pathlib import Path

import pytest

from app.board import board_row
from app.status import IST, build_status, locate, nearest, tidy_name

FIXTURES = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 27, 4, 30, tzinfo=IST)


def load(name):
    return json.loads((FIXTURES / f"{name}.json").read_text())


def stops_by_code(status):
    return {stop["code"]: stop for stop in status["stops"]}


def test_running_train():
    page = load("running")
    live = page["ltsData"]
    status = build_status(page, NOW)

    assert status["state"] == "running"
    assert not status["stale"]
    assert status["delay"] == live["delay"]
    assert status["position"]["km"] == live["distance_from_source"] + live["ahead_distance"]
    assert status["position"]["point"]
    assert status["next_stop"]["code"] == "NDLS"

    borivali = stops_by_code(status)["BVI"]
    assert borivali["status"] == "departed"
    assert borivali["arrival"] == "2026-12-26T17:20+05:30"
    assert borivali["actual_arrival"] == "2026-12-26T17:34+05:30"
    assert borivali["delay"] == 14
    assert stops_by_code(status)["RTM"]["arrival"].startswith("2026-12-27T00:25")


def test_arrived_train():
    status = build_status(load("arrived"), NOW)

    assert status["state"] == "arrived"
    assert status["next_stop"] is None
    assert not status["stale"]
    last = status["stops"][-1]
    assert (last["code"], last["status"], last["delay"]) == ("NDLS", "at", 109)


def test_cancelled_train():
    status = build_status(load("cancelled"), NOW)

    assert status["state"] == "cancelled"
    assert "cancelled" in status["message"]
    assert status["position"] is None
    assert {stop["status"] for stop in status["stops"]} == {"planned"}


def test_diverted_train_marks_only_missed_stations():
    status = build_status(load("diverted"), NOW)
    stops = stops_by_code(status)

    assert "Diverted" in status["alert"]
    assert stops["CPR"]["status"] == "departed"
    assert stops["SV"]["status"] == "skipped"
    assert stops["MAU"]["status"] == "departed"


def test_not_started_and_not_running():
    page = load("not_started")
    assert build_status(page, NOW)["state"] == "not_started"
    page["ltsData"]["is_run_day"] = False
    assert build_status(page, NOW)["state"] == "not_running"


@pytest.mark.parametrize(
    ("days", "expected"),
    [
        ("SUN,MON", "2026-12-27T17:00+05:30"),
        ("MON,THU", "2026-12-28T17:00+05:30"),
        ("SAT", "2027-01-02T17:00+05:30"),
        ("", None),
    ],
)
def test_next_run(days, expected):
    page = load("not_started")
    page["ltsData"]["run_days"] = days
    assert build_status(page, NOW)["next_run"] == expected


def test_next_run_after_this_weeks_has_left():
    page = load("not_started")
    page["ltsData"]["run_days"] = "SUN"
    assert build_status(page, NOW.replace(hour=18))["next_run"] == "2027-01-03T17:00+05:30"


def test_next_run_uses_the_timetable_when_the_live_status_disagrees():
    page = load("not_started")
    page["ltsData"]["std"] = "2026-12-27 17:10"
    status = build_status(page, NOW)
    assert status["next_run"] == status["stops"][0]["departure"] == "2026-12-27T17:00+05:30"
    page["timeTableData"] = []
    assert build_status(page, NOW)["next_run"] == "2026-12-27T17:10+05:30"


def test_no_next_run_after_the_timetable_ends():
    page = load("not_started")
    page["ltsData"]["run_days"] = "THU"
    page["timeTableData"][0]["valid_to"] = "2026-12-30"
    assert build_status(page, NOW)["next_run"] is None


def test_report_from_before_the_run_left_is_ignored():
    page = load("running")
    page["ltsData"]["update_time"] = "2026-12-26 12:18:00 +0530"
    status = build_status(page, NOW)
    assert (status["state"], status["delay"], status["updated_at"]) == ("not_started", None, None)
    assert {stop["status"] for stop in status["stops"]} == {"planned"}


def test_station_without_a_name_shows_its_code():
    page = load("running")
    page["ltsData"]["dest_stn_name"] = ""
    assert build_status(page, NOW)["destination"] == {"code": "NDLS", "name": "NDLS"}


@pytest.mark.parametrize("unknown", [-1, 0, None])
def test_unknown_platform_is_left_out(unknown):
    page = load("running")
    report = next(s for s in page["ltsData"]["previous_stations"] if s["station_code"] == "BVI")
    planned = next(s for s in page["timeTableData"][0]["route"] if s["station_code"] == "BVI")
    report["platform_number"], planned["platform_number"] = unknown, 4
    assert stops_by_code(build_status(page, NOW))["BVI"]["platform"] == 4
    planned["platform_number"] = unknown
    assert stops_by_code(build_status(page, NOW))["BVI"]["platform"] is None


def test_old_report_is_stale():
    assert build_status(load("running"), NOW.replace(hour=12))["stale"]


def test_stops_without_a_timetable():
    page = load("running")
    page["timeTableData"] = []
    status = build_status(page, NOW)

    assert [stop["code"] for stop in status["stops"]][-1] == "NDLS"
    assert stops_by_code(status)["BVI"]["delay"] == 14
    assert status["track"] == []


def test_dates_follow_run_days():
    page = load("running")
    page["ltsData"]["run_days"] = "SUN,FRI"
    dates = build_status(page, NOW)["dates"]

    assert [day["runs"] for day in dates] == [True, False, True, False, False]


def test_nearest_crosses_midnight():
    planned = datetime(2026, 12, 26, 23, 50, tzinfo=IST)
    assert nearest(planned, "00:15", 25) == datetime(2026, 12, 27, 0, 15, tzinfo=IST)
    assert nearest(planned, "", 0) is None


def test_locate_interpolates():
    track = [[20.0, 70.0, 0], [22.0, 72.0, 100]]
    assert locate(track, 50) == [21.0, 71.0]
    assert locate(track, 150) is None


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("MUMBAI CSMT~", "Mumbai CSMT"),
        ("GHAZIABAD'.", "Ghaziabad"),
        ("Karnataka SF Express", "Karnataka SF Express"),
        (None, ""),
    ],
)
def test_tidy_name(raw, expected):
    assert tidy_name(raw) == expected


@pytest.mark.parametrize(
    "started, year",
    [("2018-11-28", 2018), ("2021-03-09", 2021), ("2023-01-01", None), (None, None)],
)
def test_old_timetable(started, year):
    page = load("not_started")
    page["timeTableData"] = [{**page["timeTableData"][0], "valid_from": started or ""}]
    status = build_status(page, NOW)
    assert status["old_timetable"] == year
    assert board_row(status, status["stops"][0])["old_timetable"] == year
