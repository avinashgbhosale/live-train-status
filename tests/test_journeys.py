import json
from datetime import date
from pathlib import Path

import pytest

from app.journeys import build_journeys

ROWS = json.loads((Path(__file__).parent / "fixtures" / "journeys.json").read_text())
PUNE = {"code": "PUNE", "name": "Pune Jn"}
CSMT = {"code": "CSMT", "name": "Mumbai CSMT"}


def journeys(rows=ROWS):
    built = build_journeys(rows, date(2026, 12, 28), PUNE, CSMT)
    return {journey["number"]: journey for journey in built}


def test_start_date_is_when_the_train_left_its_first_station():
    starts = {number: journey["start_date"] for number, journey in journeys().items()}
    assert starts == {
        "22193": "2026-12-27",
        "18519": "2026-12-26",
        "22226": "2026-12-28",
        "12298": "2026-12-28",
    }


def test_start_date_is_unknown_without_a_day_count():
    row = {**ROWS[0], "from_day": None}
    assert journeys([row])["22226"]["start_date"] is None


def test_arrival_after_midnight_is_on_the_next_day():
    train = journeys()["12298"]
    assert (train["departs"], train["arrives"]) == (
        "2026-12-28T21:00+05:30",
        "2026-12-29T00:30+05:30",
    )


def test_stations():
    trains = journeys()
    assert trains["22226"]["to"] == CSMT
    assert trains["22193"]["to"] == {"code": "PNVL", "name": "Panvel"}


def test_run_days_are_in_week_order():
    assert journeys()["22226"]["run_days"] == ["MON", "TUE", "WED", "FRI", "SAT", "SUN"]


def test_only_reliable_classes_are_kept():
    row = {**ROWS[0], "journey_class": ["1A", "2A", "3E", "SL"]}
    assert journeys([row])["22226"]["classes"] == ["SL", "2A"]
    assert journeys([{**row, "journey_class": None}])["22226"]["classes"] == []


@pytest.mark.parametrize(
    "gap", [{"from_std": None}, {"duration_min": None}, {"train_number": "X1"}]
)
def test_unusable_rows_are_left_out(gap):
    assert journeys([{**ROWS[0], **gap}, ROWS[1]]).keys() == {"22193"}


@pytest.mark.parametrize(
    ("changes", "unconfirmed"),
    [
        ({}, False),
        ({"train_from": "tmp"}, False),
        ({"from_day": None}, False),
        ({"train_from": "tmp", "from_day": None}, True),
    ],
)
def test_marks_special_trains_that_may_not_run(changes, unconfirmed):
    ends = {"code": "PUNE", "name": "Pune Jn"}, {"code": "CSMT", "name": "Mumbai CSMT"}
    [journey] = build_journeys([{**ROWS[0], **changes}], date(2026, 12, 28), *ends)
    assert journey["unconfirmed"] is unconfirmed
