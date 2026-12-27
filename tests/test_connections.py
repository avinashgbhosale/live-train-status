from datetime import date, datetime

import httpx
import pytest

from app.connections import change_days, join
from app.status import IST
from tests.test_api import api, upstream  # noqa: F401

NOW = datetime(2026, 12, 28, 6, 0, tzinfo=IST)


def train(number, start, departs, end, arrives):
    return {
        "number": number,
        "from": {"code": start, "name": start},
        "to": {"code": end, "name": end},
        "departs": f"2026-12-{departs}+05:30",
        "arrives": f"2026-12-{arrives}+05:30",
        "unconfirmed": False,
    }


FIRST = train("11111", "A", "28T08:00", "HUB", "28T12:00")


def summary(journeys):
    return [([leg["number"] for leg in j["trains"]], j["wait"], j["minutes"]) for j in journeys]


@pytest.mark.parametrize(
    ("departs", "found"),
    [("28T12:59", False), ("28T13:00", True), ("28T20:00", True), ("28T20:01", False)],
)
def test_wait_between_trains(departs, found):
    second = train("22222", "HUB", departs, "B", "29T01:00")
    assert bool(join([FIRST], [second], NOW)) == found


def test_joins_only_at_the_same_station_with_another_train_still_to_leave():
    second = train("22222", "HUB", "28T14:00", "B", "28T20:00")
    assert summary(join([FIRST], [second], NOW)) == [(["11111", "22222"], 120, 720)]
    assert join([FIRST], [{**second, "from": {"code": "NEAR", "name": "Near"}}], NOW) == []
    assert join([FIRST], [{**second, "number": "11111"}], NOW) == []
    assert join([FIRST], [second], NOW.replace(hour=9)) == []
    assert join([{**FIRST, "unconfirmed": True}], [second], NOW) == []
    assert join([FIRST], [{**second, "unconfirmed": True}], NOW) == []


def test_two_trains_change_where_the_wait_is_longest():
    first = [FIRST, train("11111", "A", "28T08:00", "HUB2", "28T13:00")]
    second = [
        train("22222", "HUB", "28T15:00", "B", "28T20:00"),
        train("22222", "HUB2", "28T14:30", "B", "28T20:00"),
    ]
    assert summary(join(first, second, NOW)) == [(["11111", "22222"], 180, 720)]


def test_leaves_out_worse_journeys():
    first = [
        FIRST,
        train("33333", "A", "28T07:00", "HUB", "28T12:30"),
        train("44444", "A", "28T09:00", "HUB", "28T17:00"),
    ]
    second = [
        train("22222", "HUB", "28T14:00", "B", "28T20:00"),
        train("55555", "HUB", "28T19:00", "B", "29T01:00"),
    ]
    found = summary(join(first, second, NOW))
    assert [numbers for numbers, *_ in found] == [["11111", "22222"], ["44444", "55555"]]


def test_change_days():
    late = train("11111", "A", "28T08:00", "HUB", "28T17:00")
    assert change_days([FIRST]) == {date(2026, 12, 28)}
    assert change_days([late]) == {date(2026, 12, 28), date(2026, 12, 29)}
    assert change_days([]) == set()


def test_one_change_reply(api, upstream):  # noqa: F811
    path = "/api/trains-between/one-change?from=PUNE&to=CSMT"
    reply = api.get(path)
    assert reply.status_code == 200
    assert reply.json().keys() == {"from", "to", "date", "journeys", "unchecked"}
    assert reply.json()["unchecked"] == 0
    requests = len(upstream["calls"])
    assert api.get(path).json() == reply.json()
    assert len(upstream["calls"]) == requests
    assert api.get(path.replace("CSMT", "PUNE")).status_code == 422


def test_counts_junctions_that_did_not_load(api, upstream):  # noqa: F811
    stations = api.get("/api/stations?q=pune").json()

    def respond(request):
        if request.url.host == "api.railyatri.in":
            items = [{"station_code": s["code"], "station_name": s["name"]} for s in stations]
            return httpx.Response(200, json={"success": True, "items": items})
        if request.url.params["to"] == "NDLS":
            return httpx.Response(500)
        return httpx.Response(200, json={"train_between_stations": []})

    upstream["respond"] = respond
    reply = api.get("/api/trains-between/one-change?from=PUNE&to=CSMT").json()
    assert reply["journeys"] == []
    assert reply["unchecked"] == 1
