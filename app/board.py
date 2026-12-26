"""Works out which trains are due at a station, from its timetable page and each train's status."""

import html
import re
from datetime import date, datetime, timedelta
from typing import Any

from app.status import IST, WEEKDAYS, parse_clock, tidy_name

LOOK_BACK = timedelta(hours=1)
LOOK_AHEAD = timedelta(hours=2)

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


def due_calls(calls: list[dict[str, Any]], now: datetime) -> list[tuple[dict[str, Any], datetime]]:
    """The calls that may be due around now, each with its planned time.

    Most rows give the days the train is at this station, a few the days it left its first one, so
    either is accepted here. The live status then tells whether the train really runs.
    """
    due = []
    for call in calls:
        for days in (-1, 0, 1):
            moment = datetime.combine(now.date() + timedelta(days=days), call["clock"], IST)
            letters = {WEEKDAYS[moment.weekday() - n][0] for n in (0, 1)}
            may_run = not call["days"] or letters & call["days"]
            if may_run and now - LOOK_BACK <= moment <= now + LOOK_AHEAD:
                due.append((call, moment))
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
        "arrival": stop["arrival"],
        "departure": stop["departure"],
        "expected_arrival": stop["actual_arrival"],
        "expected_departure": stop["actual_departure"],
        "delay": stop["delay"],
        "platform": stop["platform"],
        "state": state,
    }


def order(row: dict[str, Any]) -> str:
    return (
        row["expected_arrival"] or row["expected_departure"] or row["arrival"] or row["departure"]
    )
