"""Joins two timetables into journeys with one change of train."""

from datetime import date, datetime, timedelta
from typing import Any

# Large stations spread over the network. Each one costs two or three requests per search.
JUNCTIONS = (
    "NDLS CNB PRYJ DDU LKO BSB PNBE HWH ASN KGP BBS BZA MAS SBC SC NGP BPL ET JBP BSL KYN PUNE BRC "
    "ADI RTM KOTA JP AGC JHS UMB GKP NJP R BSP VSKP GTL ERS CBE MMCT SUR"
).split()
MIN_WAIT = timedelta(hours=1)
MAX_WAIT = timedelta(hours=8)
MAX_SHOWN = 10


def change_days(trains: list[dict[str, Any]]) -> set[date]:
    """The days on which a second train could leave after one of these arrives."""
    arrivals = [datetime.fromisoformat(train["arrives"]) for train in trains]
    return {(arrival + wait).date() for arrival in arrivals for wait in (MIN_WAIT, MAX_WAIT)}


def join(
    first: list[dict[str, Any]], second: list[dict[str, Any]], now: datetime
) -> list[dict[str, Any]]:
    """The best journeys, in order of departure.

    Two trains can meet at several stations. The one with the longest wait is kept, as the whole
    journey takes the same time and a late first train is then less likely to miss the second.
    Trains that may not run are left out.
    """
    by_station: dict[str, list[dict[str, Any]]] = {}
    for train in second:
        if train["unconfirmed"]:
            continue
        by_station.setdefault(train["from"]["code"], []).append(train)
    pairs: dict[tuple[str, ...], dict[str, Any]] = {}
    for one in first:
        if one["unconfirmed"] or datetime.fromisoformat(one["departs"]) < now:
            continue
        for two in by_station.get(one["to"]["code"], []):
            wait = datetime.fromisoformat(two["departs"]) - datetime.fromisoformat(one["arrives"])
            if one["number"] == two["number"] or not MIN_WAIT <= wait <= MAX_WAIT:
                continue
            key = (one["number"], one["departs"], two["number"], two["arrives"])
            minutes = int(wait.total_seconds() // 60)
            if key not in pairs or pairs[key]["wait"] < minutes:
                total = datetime.fromisoformat(two["arrives"]) - datetime.fromisoformat(
                    one["departs"]
                )
                pairs[key] = {
                    "trains": [one, two],
                    "wait": minutes,
                    "minutes": int(total.total_seconds() // 60),
                }
    return drop_worse(list(pairs.values()))


def drop_worse(journeys: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Leaves out a journey if another leaves no earlier and arrives no later."""
    best: list[dict[str, Any]] = []
    latest_first = sorted(
        journeys,
        key=lambda journey: (
            -datetime.fromisoformat(journey["trains"][0]["departs"]).timestamp(),
            journey["trains"][1]["arrives"],
            -journey["wait"],
        ),
    )
    for journey in latest_first:
        if not best or journey["trains"][1]["arrives"] < best[-1]["trains"][1]["arrives"]:
            best.append(journey)
    quickest = sorted(best, key=lambda journey: journey["minutes"])[:MAX_SHOWN]
    return sorted(quickest, key=lambda journey: journey["trains"][0]["departs"])
