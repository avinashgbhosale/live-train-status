"""Works out which trains are due at a station, from its timetable page and each train's status."""

import html
import re
from datetime import date, datetime, timedelta
from typing import Any

from app.status import IST, WEEKDAYS, parse_clock, tidy_name

LOOK_BACK = timedelta(hours=1)
LOOK_AHEAD = timedelta(hours=2)
BOARD_WINDOW = (-LOOK_BACK, LOOK_AHEAD)
# Ends after the board's window starts, so no train falls between two replies loaded minutes apart.
LATE_WINDOW = (timedelta(hours=-8), timedelta(minutes=-50))

ROW = re.compile(r'<tr class="(?:show|hide)_list">(.*?)</tr>', re.S)
CELL = re.compile(r"<td[^>]*>(.*?)</td>", re.S)
TRAIN = re.compile(r"(.*)\((\d{5})\)")


def parse_calls(page: str) -> list[dict[str, Any]]:
    """Every train in a station page. `days` holds first letters, so T is Tuesday or Thursday."""
    calls = {}
    for row in ROW.findall(page):
        cells = [
            " ".join(html.unescape(re.sub(r"<[^>]+>", " ", cell)).split())
            for cell in CELL.findall(row)
        ]
        train = TRAIN.fullmatch(cells[0]) if len(cells) >= 5 else None
        clock = train and (parse_clock(cells[1]) or parse_clock(cells[2]))
        if clock:
            calls[train[2]] = {
                "number": train[2],
                "name": tidy_name(train[1]),
                "clock": clock,
                "days": set(re.findall(r"[A-Z]", cells[4])),
            }
    return list(calls.values())


def due_calls(
    calls: list[dict[str, Any]],
    now: datetime,
    window: tuple[timedelta, timedelta] = BOARD_WINDOW,
) -> list[tuple[dict[str, Any], datetime]]:
    """The calls planned in a window around now, each with its planned time.

    Most rows give the days the train is at this station, a few the days it left its first one, so
    either is accepted here. The live status then tells whether the train really runs.
    """
    first, last = window
    due = []
    for call in calls:
        for days in (-1, 0, 1):
            moment = datetime.combine(now.date() + timedelta(days=days), call["clock"], IST)
            letters = {WEEKDAYS[moment.weekday() - n][0] for n in (0, 1)}
            may_run = not call["days"] or letters & call["days"]
            if may_run and now + first <= moment <= now + last:
                due.append((call, moment))
    return due


def timetable_calls(
    rows: list[dict[str, Any]],
    code: str,
    leaves: date,
    now: datetime,
    window: tuple[timedelta, timedelta] = BOARD_WINDOW,
) -> dict[str, datetime]:
    """Planned times at a station, by train, from a timetable to or from it for one day."""
    first, last = window
    due = {}
    for row in rows:
        clock = parse_clock(row["from_std"])
        if code not in (row["from"], row["to"]) or not clock or row["duration_min"] is None:
            continue
        moment = datetime.combine(leaves, clock, IST)
        if row["to"] == code:
            moment += timedelta(minutes=row["duration_min"])
        if now + first <= moment <= now + last:
            due[row["train_number"]] = moment
    return due


def find_stop(status: dict[str, Any], code: str) -> dict[str, Any] | None:
    return next((stop for stop in status["stops"] if stop["code"] == code), None)


def journey_day(status: dict[str, Any], stop: dict[str, Any]) -> int:
    """How many days after leaving its first station the train is planned at this stop."""
    planned = datetime.fromisoformat(stop["arrival"] or stop["departure"])
    return (planned.date() - date.fromisoformat(status["start_date"])).days


def board_row(status: dict[str, Any], stop: dict[str, Any]) -> dict[str, Any] | None:
    """One line of the board, or nothing if the train does not run or has already left."""
    if status["state"] == "not_running" or stop["status"] in ("departed", "unreported"):
        return None
    if status["state"] == "arrived" and stop["status"] != "skipped":
        return None
    if status["stale"]:
        stop = {**stop, "actual_arrival": None, "actual_departure": None, "delay": None}
    state = {"at": "at", "skipped": "diverted"}.get(stop["status"], "expected")
    if status["state"] == "cancelled":
        state = "cancelled"
    elif stop["delay"] is None and state != "diverted":
        state = "planned"
    return {
        "number": status["number"],
        "name": status["name"],
        "source": status["source"],
        "destination": status["destination"],
        "start_date": status["start_date"],
        "old_timetable": status["old_timetable"],
        "arrival": stop["arrival"],
        "departure": stop["departure"],
        "expected_arrival": stop["actual_arrival"],
        "expected_departure": stop["actual_departure"],
        "delay": stop["delay"],
        "platform": stop["platform"],
        "state": state,
    }


def still_to_come(row: dict[str, Any], now: datetime) -> bool:
    """Whether a train planned long ago is reported to be here or on its way.

    A forecast that passed long ago is more likely a missing report than a train yet to come.
    """
    if row["state"] == "at":
        return True
    expected = row["expected_departure"] or row["expected_arrival"]
    return (
        row["state"] == "expected"
        and expected is not None
        and datetime.fromisoformat(expected) >= now - LOOK_BACK
    )


def order(row: dict[str, Any]) -> str:
    return (
        row["expected_arrival"] or row["expected_departure"] or row["arrival"] or row["departure"]
    )
