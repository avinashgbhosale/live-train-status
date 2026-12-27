"""Turns raw RailYatri timetable rows into the trains between two stations."""

import re
from datetime import date, datetime, timedelta
from typing import Any

from app.board import board_row, find_stop
from app.status import IST, MAX_DAYS_AGO, WEEKDAYS, station, tidy_name

MAX_DAYS_AHEAD = 120
LOOK_BACK = timedelta(hours=8)
LOOK_AHEAD = timedelta(hours=3)
# RailYatri is often wrong about the other classes. See docs/research.md.
CLASSES = ("SL", "3A", "2A")


def tidy_stations(items: list[dict[str, Any]]) -> list[dict[str, str]]:
    return [station(item.get("station_code"), item.get("station_name")) for item in items]


def build_journeys(
    rows: list[dict[str, Any]], day: date, origin: dict[str, str], destination: dict[str, str]
) -> list[dict[str, Any]]:
    """Trains in order of departure. Some use a nearby station instead of the one asked for."""
    asked_for = {place["code"]: place for place in (origin, destination)}
    journeys = []
    for row in rows:
        if not re.fullmatch(r"\d{5}", row["train_number"] or ""):
            continue
        if not row["from_std"] or row["duration_min"] is None:
            continue
        departs = datetime.strptime(f"{day} {row['from_std']}", "%Y-%m-%d %H:%M").replace(
            tzinfo=IST
        )
        days_on_the_way = row.get("from_day")
        start = None if days_on_the_way is None else day - timedelta(days=days_on_the_way)
        run_days = {name.upper() for name in row.get("run_days") or []}
        journeys.append(
            {
                "number": row["train_number"],
                "name": tidy_name(row.get("train_name")),
                "from": asked_for.get(row["from"])
                or station(row["from"], row.get("from_station_name")),
                "to": asked_for.get(row["to"]) or station(row["to"], row.get("to_station_name")),
                "departs": departs.isoformat(timespec="minutes"),
                "arrives": (departs + timedelta(minutes=row["duration_min"])).isoformat(
                    timespec="minutes"
                ),
                "minutes": row["duration_min"],
                "km": row.get("distance"),
                "run_days": [name for name in WEEKDAYS if name in run_days],
                "classes": [name for name in CLASSES if name in (row.get("journey_class") or [])],
                "start_date": start.isoformat() if start else None,
                # Rows like this are special trains, nearly all without a timetable or live status.
                "unconfirmed": row.get("train_from") == "tmp" and start is None,
            }
        )
    return sorted(journeys, key=lambda journey: (journey["departs"], journey["arrives"]))


def due_journeys(journeys: list[dict[str, Any]], now: datetime) -> list[dict[str, Any]]:
    """Trains that could still be caught or will leave soon, and whose run is known."""
    due = []
    for journey in journeys:
        if not journey["start_date"]:
            continue
        days_ago = (now.date() - date.fromisoformat(journey["start_date"])).days
        departs = datetime.fromisoformat(journey["departs"])
        if 0 <= days_ago <= MAX_DAYS_AGO and now - LOOK_BACK <= departs <= now + LOOK_AHEAD:
            due.append(journey)
    return due


def live_times(status: dict[str, Any], journey: dict[str, Any]) -> dict[str, Any] | None:
    """Nothing if the train does not run that day or does not list the station."""
    stop = find_stop(status, journey["from"]["code"])
    if status["state"] == "not_running" or not stop:
        return None
    row = board_row(status, stop) or {}
    state = row.get("state", "left")
    end = find_stop(status, journey["to"]["code"])
    if end and end["status"] == "skipped" and state != "cancelled":
        state = "diverted"
    on_its_way = state in ("at", "expected")
    return {
        "state": state,
        "delay": row["delay"] if on_its_way else None,
        "expected_departure": row["expected_departure"] if on_its_way else None,
        "expected_arrival": end["actual_arrival"] if on_its_way and end else None,
        "platform": row.get("platform"),
    }
