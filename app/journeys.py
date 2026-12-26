"""Turns raw RailYatri timetable rows into the trains between two stations."""

import re
from datetime import date, datetime, timedelta
from typing import Any

from app.status import IST, WEEKDAYS, station, tidy_name

MAX_DAYS_AHEAD = 120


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
                "start_date": start.isoformat() if start else None,
            }
        )
    return sorted(journeys, key=lambda journey: (journey["departs"], journey["arrives"]))
