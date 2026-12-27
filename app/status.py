"""Turns raw RailYatri page data into the status the web page shows."""

import re
from datetime import date, datetime, time, timedelta, timezone
from typing import Any

IST = timezone(timedelta(hours=5, minutes=30), "IST")
WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
MAX_DAYS_AGO = 4
# See docs/research.md.
OLD_AFTER = timedelta(days=5 * 365)
STALE_AFTER = timedelta(hours=3)
POSITION_KINDS = {"A": "at", "D": "departed", "T": "passed"}
ACRONYMS = {
    "AC", "BG", "CSMT", "DEMU", "EMU", "KSR", "LTT", "MEMU", "MG", "MGR", "MMCT", "NG",
    "SF", "SMVB", "SMVD", "SMVT", "SSS", "II",
}  # fmt: skip


def tidy_name(name: str | None) -> str:
    """`MUMBAI CSMT~` -> `Mumbai CSMT`; names already in mixed case keep their own casing."""

    def word(match: re.Match) -> str:
        text = match.group(0)
        if text in ACRONYMS or not text.isupper():
            return text
        return text.capitalize()

    cleaned = " ".join((name or "").strip(" ~.'").split())
    return re.sub(r"[A-Za-z]+", word, cleaned)


def tidy_search_result(train: dict[str, Any]) -> dict[str, Any]:
    return {
        "number": train["train_number"],
        "name": tidy_name(train.get("train_name")),
        "source": station(train.get("src_stn_code"), train.get("src_stn_name")),
        "destination": station(train.get("dstn_stn_code"), train.get("dstn_stn_name")),
    }


def station(code: str | None, name: str | None) -> dict[str, str]:
    return {"code": code or "", "name": tidy_name(name) or code or ""}


def build_status(page: dict[str, Any], now: datetime) -> dict[str, Any]:
    live = drop_early_report(page["ltsData"])
    start = date.fromisoformat(live["train_start_date"])
    timetable = pick_timetable(page.get("timeTableData") or [], start)
    route = timetable.get("route") or []
    updated_at = parse_update_time(live.get("update_time"))
    state = find_state(live)
    track = build_track(route)
    position = build_position(live, track) if state in ("running", "arrived") else None
    stops = build_stops(live, route, start, state)
    run_days = [day for day in (live.get("run_days") or "").split(",") if day]
    alert = (live.get("new_alert_msg") or "").strip()

    return {
        "number": live["train_number"],
        "name": tidy_name(live.get("train_name")),
        "source": station(live.get("source"), live.get("source_stn_name")),
        "destination": station(live.get("destination"), live.get("dest_stn_name")),
        "run_days": run_days,
        "next_run": next_run(live, run_days, page.get("timeTableData") or [], now),
        "start_date": start.isoformat(),
        "dates": recent_dates(run_days, now),
        "state": state,
        "message": live.get("new_message") if state not in ("running", "arrived") else None,
        "alert": alert if state == "running" and alert else None,
        "delay": live.get("delay") if position else None,
        "position": position,
        "next_stop": next(
            (stop for stop in stops if stop["status"] == "upcoming" and state == "running"), None
        ),
        "total_km": live.get("total_distance") or (stops[-1]["km"] if stops else None),
        "updated_at": updated_at.isoformat() if updated_at else None,
        "stale": bool(state == "running" and updated_at and now - updated_at > STALE_AFTER),
        "old_timetable": old_timetable(timetable, start),
        "stops": stops,
        "track": track,
    }


def drop_early_report(live: dict[str, Any]) -> dict[str, Any]:
    """Some runs carry a report from before they left, which belongs to an earlier run."""
    reported = parse_update_time(live.get("update_time"))
    try:
        starts = datetime.strptime(live.get("std") or "", "%Y-%m-%d %H:%M").replace(tzinfo=IST)
    except ValueError:
        return live
    if reported is None or reported >= starts or not live.get("current_station_code"):
        return live
    unreported = dict.fromkeys(["current_station_code", "delay", "at_dstn", "update_time"])
    return {**live, **unreported, "previous_stations": [], "upcoming_stations": []}


def find_state(live: dict[str, Any]) -> str:
    message = (live.get("new_message") or "").lower()
    if not live.get("is_run_day", True):
        return "not_running"
    if "cancel" in message:
        return "cancelled"
    if live.get("at_dstn"):
        return "arrived"
    if live.get("current_station_code"):
        return "running"
    return "not_started"


def delays_of(status: dict[str, Any]) -> dict[str, Any]:
    """Stations not reached yet are left out, because they carry a forecast and often just 0."""
    reached = [stop for stop in status["stops"] if stop["status"] in ("at", "departed")]
    return {
        "start_date": status["start_date"],
        "state": status["state"],
        "delays": {stop["code"]: stop["delay"] for stop in reached if stop["delay"] is not None},
    }


def pick_timetable(timetables: list[dict[str, Any]], start: date) -> dict[str, Any]:
    for timetable in timetables:
        if is_valid(timetable, start):
            return timetable
    return timetables[0] if timetables else {}


def old_timetable(timetable: dict[str, Any], day: date) -> int | None:
    """The year a timetable started, if that is so long ago that its times are often wrong."""
    started = timetable.get("valid_from") or ""
    return int(started[:4]) if started and started < (day - OLD_AFTER).isoformat() else None


def is_valid(timetable: dict[str, Any], day: date) -> bool:
    return timetable.get("valid_from", "") <= day.isoformat() <= timetable.get("valid_to", "9999")


def next_run(
    live: dict[str, Any], run_days: list[str], timetables: list[dict[str, Any]], now: datetime
) -> str | None:
    """When the train is next planned to leave its first station, if that is within a week."""
    today = now.astimezone(IST).date()
    for day in (today + timedelta(days=n) for n in range(8)):
        if WEEKDAYS[day.weekday()] not in run_days:
            continue
        leaves = planned_start(live, timetables, day)
        if leaves and leaves > now:
            return iso(leaves)
    return None


def planned_start(
    live: dict[str, Any], timetables: list[dict[str, Any]], day: date
) -> datetime | None:
    """From the timetable, because the live status sometimes gives another time."""
    midnight = datetime.combine(day, time(), IST)
    if timetables:
        route = next((t.get("route") for t in timetables if is_valid(t, day)), None)
        minutes = route[0].get("std_min") if route else None
        return None if minutes is None else midnight + timedelta(minutes=minutes)
    try:
        leaves = datetime.strptime(live.get("std") or "", "%Y-%m-%d %H:%M")
    except ValueError:
        return None
    return midnight.replace(hour=leaves.hour, minute=leaves.minute)


def recent_dates(run_days: list[str], now: datetime) -> list[dict[str, Any]]:
    today = now.astimezone(IST).date()
    days = [today - timedelta(days=n) for n in range(MAX_DAYS_AGO + 1)]
    return [
        {"date": day.isoformat(), "runs": not run_days or WEEKDAYS[day.weekday()] in run_days}
        for day in days
    ]


def parse_update_time(value: str | None) -> datetime | None:
    try:
        return datetime.strptime(value or "", "%Y-%m-%d %H:%M:%S %z")
    except ValueError:
        return None


def build_track(route: list[dict[str, Any]]) -> list[list[float]]:
    """Route points as [lat, lng, km], leaving out stations without usable coordinates."""
    track = []
    for point in route:
        try:
            lat, lng = float(point["lat"]), float(point["lng"])
            km = float(point["distance_from_source"])
        except (KeyError, TypeError, ValueError):
            continue
        if 6 <= lat <= 38 and 68 <= lng <= 98:
            track.append([round(lat, 5), round(lng, 5), km])
    return track


def build_position(live: dict[str, Any], track: list[list[float]]) -> dict[str, Any]:
    ahead = live.get("ahead_distance") or 0
    km = (live.get("distance_from_source") or 0) + ahead
    point = locate(track, km)
    if not point:
        try:
            point = [float(live["cur_stn_lat"]), float(live["cur_stn_lng"])]
        except (KeyError, TypeError, ValueError):
            point = None
    return {
        "station": station(live.get("current_station_code"), live.get("current_station_name")),
        "kind": POSITION_KINDS.get(live.get("status"), "passed"),
        "time": live.get("eta") if live.get("status") == "A" else live.get("etd"),
        "ahead_km": ahead,
        "km": km,
        "point": point,
    }


def locate(track: list[list[float]], km: float) -> list[float] | None:
    for before, after in zip(track, track[1:], strict=False):
        if before[2] <= km <= after[2]:
            span = after[2] - before[2]
            share = (km - before[2]) / span if span else 0
            return [round(before[i] + (after[i] - before[i]) * share, 5) for i in (0, 1)]
    return None


def build_stops(
    live: dict[str, Any], route: list[dict[str, Any]], start: date, state: str
) -> list[dict[str, Any]]:
    previous = {s["station_code"]: s for s in live.get("previous_stations") or []}
    upcoming = {s["station_code"]: s for s in live.get("upcoming_stations") or []}
    previous.pop("", None)
    upcoming.pop("", None)
    current = live.get("current_station_code")
    current_km = live.get("distance_from_source") or 0
    midnight = datetime.combine(start, time(), IST)

    planned = [point for point in route if point.get("stop")]
    if not planned:
        planned = [from_live(s) for s in [*previous.values(), *upcoming.values()]]

    diverted = diverted_codes(
        live.get("diverted_stations"), [point["station_code"] for point in route]
    )

    stops = []
    for index, point in enumerate(planned):
        code = point["station_code"]
        km = round(float(point.get("distance_from_source") or 0))
        first, last = index == 0, index == len(planned) - 1
        arrival = None if first else midnight + timedelta(minutes=point["sta_min"])
        departure = None if last else midnight + timedelta(minutes=point["std_min"])
        report = previous.get(code) or upcoming.get(code)
        status = "planned"

        if state in ("running", "arrived"):
            if code == current:
                report = report or current_report(live)
                status = "at" if live.get("status") == "A" else "departed"
            elif code in previous:
                status = "departed"
            elif code in upcoming:
                status = "upcoming"
            elif km > current_km:
                status = "upcoming"
            else:
                status = "skipped" if code in diverted else "unreported"

        actual_arrival = actual_departure = None
        if report:
            lag = report.get("arrival_delay") or 0
            actual_arrival = nearest(arrival, report.get("eta"), lag)
            actual_departure = nearest(departure, report.get("etd"), lag)

        reference = (actual_arrival, arrival) if arrival else (actual_departure, departure)
        stops.append(
            {
                **station(code, point.get("station_name")),
                "km": km,
                "platform": platform(report or {}) or platform(point),
                "halt": point.get("halt") or 0,
                "arrival": iso(arrival),
                "departure": iso(departure),
                "actual_arrival": iso(actual_arrival),
                "actual_departure": iso(actual_departure),
                "delay": minutes_between(*reference),
                "status": status,
            }
        )
    return stops


def diverted_codes(ends: list[str] | None, codes: list[str]) -> set[str]:
    """Stations strictly between the two ends of a reported diversion."""
    if not ends or ends[0] not in codes or ends[-1] not in codes:
        return set()
    first, last = sorted((codes.index(ends[0]), codes.index(ends[-1])))
    return set(codes[first + 1 : last])


def from_live(stop: dict[str, Any]) -> dict[str, Any]:
    offset = (stop.get("a_day") or 0) * 1440

    def minutes(value: str | None) -> int:
        clock = parse_clock(value) or time()
        return offset + clock.hour * 60 + clock.minute

    arrival, departure = minutes(stop.get("sta")), minutes(stop.get("std"))
    if departure < arrival:
        departure += 1440
    return {**stop, "sta_min": arrival, "std_min": departure}


def platform(row: dict[str, Any]) -> int | None:
    """The source sends 0 or -1 when it does not know the platform."""
    number = row.get("platform_number")
    return number if number and number > 0 else None


def current_report(live: dict[str, Any]) -> dict[str, Any]:
    return {
        "eta": live.get("eta"),
        "etd": live.get("etd"),
        "arrival_delay": live.get("delay"),
        "platform_number": live.get("platform_number"),
    }


def parse_clock(value: str | None) -> time | None:
    try:
        return datetime.strptime(value or "", "%H:%M").time()
    except ValueError:
        return None


def nearest(planned: datetime | None, clock: str | None, delay: int) -> datetime | None:
    """The moment with this clock time that is closest to `planned` plus `delay` minutes."""
    reading = parse_clock(clock)
    if planned is None or reading is None:
        return None
    expected = planned + timedelta(minutes=delay)
    same_day = expected.replace(hour=reading.hour, minute=reading.minute)
    options = [same_day + timedelta(days=n) for n in (-1, 0, 1)]
    return min(options, key=lambda option: abs(option - expected))


def minutes_between(actual: datetime | None, planned: datetime | None) -> int | None:
    if actual is None or planned is None:
        return None
    return round((actual - planned).total_seconds() / 60)


def iso(value: datetime | None) -> str | None:
    return value.isoformat(timespec="minutes") if value else None
