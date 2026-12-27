"""Works out which trains are in a district now, from the lists of trains at its stations."""

import json
from datetime import date, datetime, time, timedelta
from functools import cache
from pathlib import Path
from typing import Any

from app.board import due_calls
from app.status import IST, pick_timetable

FILE = Path(__file__).with_name("districts.json")
# A train in the district is planned at one of its stations around now, or was if it is late.
DISTRICT_WINDOW = (timedelta(hours=-8), timedelta(hours=1))
# Numbers of suburban trains start with these. There are hundreds around Mumbai and Kolkata, and
# they are rarely hours late, so fewer of them are looked up.
SUBURBAN = ("3", "4", "9")
SUBURBAN_WINDOW = (timedelta(hours=-3), timedelta(minutes=30))
# After an hour a moving train is likely to be somewhere else.
RECENT = timedelta(hours=1)

Outline = list[list[list[float]]]


@cache
def load_districts() -> dict[str, dict[str, Any]]:
    """Name, state, station codes and outline of each district. Made by scripts/districts.py."""
    return json.loads(FILE.read_text(encoding="utf-8"))


def is_inside(point: list[float], outline: Outline) -> bool:
    return any(is_in_part(point, part) for part in outline)


def is_in_part(point: list[float], part: list[list[float]]) -> bool:
    """Counts the edges to the east of the point: an odd number means it is inside."""
    lat, lng = point
    inside = False
    for (lat1, lng1), (lat2, lng2) in zip(part, part[1:], strict=False):
        if (lat1 > lat) != (lat2 > lat):
            crossing = lng1 + (lat - lat1) / (lat2 - lat1) * (lng2 - lng1)
            inside ^= lng < crossing
    return inside


def planned_minutes(page: dict[str, Any], start: date, codes: set[str]) -> dict[str, int]:
    """Minutes from midnight of the first day to each station, also where it does not stop."""
    route = pick_timetable(page.get("timeTableData") or [], start).get("route") or []
    planned = {}
    for index, point in enumerate(route):
        # The source gives an arrival of 0 at the first station.
        minutes = point.get("sta_min" if index else "std_min")
        if point.get("station_code") in codes and minutes is not None:
            planned[point["station_code"]] = minutes
    return planned


def days_since_start(
    calls: list[tuple[str, datetime]], days: dict[str, int], today: date
) -> set[int]:
    """Which runs are due at these stations, as the number of days since each one started."""
    return {(today - moment.date()).days + days[code] for code, moment in calls if code in days}


def calls_in_district(calls: list[dict[str, Any]], now: datetime) -> list[tuple[str, datetime]]:
    """The trains at one station that can be in its district now, with their planned time there."""
    local = [call for call in calls if call["number"].startswith(SUBURBAN)]
    others = [call for call in calls if not call["number"].startswith(SUBURBAN)]
    due = due_calls(others, now, DISTRICT_WINDOW) + due_calls(local, now, SUBURBAN_WINDOW)
    return [(call["number"], moment) for call, moment in due]


def is_recent(status: dict[str, Any], now: datetime) -> bool:
    """Whether the report tells where the train is now.

    Some suburban trains always have a new report that they just left their first station, so the
    time expected at the next one is checked too.
    """
    next_stop = status["next_stop"]
    expected = next_stop and (next_stop["actual_arrival"] or next_stop["arrival"])
    times = [status["updated_at"], expected or status["updated_at"]]
    return all(value and now - datetime.fromisoformat(value) <= RECENT for value in times)


def place_train(
    status: dict[str, Any], planned: dict[str, int], outline: Outline, now: datetime
) -> dict[str, Any] | None:
    """The train if it is in the district. `position` is null if only its timetable says so."""
    if status["state"] not in ("running", "not_started"):
        return None
    position = status["position"]
    if position and is_recent(status, now):
        point = position["point"]
        here = is_inside(point, outline) if point else position["station"]["code"] in planned
    else:
        # Assumes that a train without a recent report is still as late as it was.
        minutes = [minute + (status["delay"] or 0) for minute in planned.values()]
        midnight = datetime.combine(date.fromisoformat(status["start_date"]), time(), IST)
        since_midnight = (now - midnight).total_seconds() / 60
        here = bool(minutes) and min(minutes) <= since_midnight <= max(minutes)
        position = None
    if not here:
        return None
    next_stop = status["next_stop"] if position else None
    return {
        "number": status["number"],
        "name": status["name"],
        "source": status["source"],
        "destination": status["destination"],
        "start_date": status["start_date"],
        "old_timetable": status["old_timetable"],
        "position": position,
        "delay": status["delay"] if position else None,
        "next_stop": next_stop
        and {
            "code": next_stop["code"],
            "name": next_stop["name"],
            "expected": next_stop["actual_arrival"] or next_stop["arrival"],
        },
        "updated_at": status["updated_at"],
    }
