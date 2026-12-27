import json
from datetime import datetime, timedelta
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from starlette.applications import Starlette
from starlette.routing import Mount

from app import main
from app.railyatri import RailYatriClient
from app.status import IST

FIXTURES = Path(__file__).parent / "fixtures"
STATIONS = [("PUNE", "PUNE JN"), ("CSMT", "MUMBAI CSMT")]
RUNS = {"0": "not_started", "1": "running", "2": "arrived"}


class FixedDatetime(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 12, 27, 4, 30, tzinfo=IST).astimezone(tz)


@pytest.fixture
def upstream():
    """Requests seen by the fake upstream, and the response override it should use."""
    return {"calls": [], "respond": None}


@pytest.fixture
def api(upstream, monkeypatch):
    def handle(request: httpx.Request) -> httpx.Response:
        upstream["calls"].append(request)
        if upstream["respond"]:
            return upstream["respond"](request)
        if request.url.host == "api.railyatri.in":
            items = [{"station_code": code, "station_name": name} for code, name in STATIONS]
            return httpx.Response(200, json={"success": True, "items": items})
        if request.url.host == "trainticketapi.railyatri.in":
            rows = json.loads((FIXTURES / "journeys.json").read_text())
            return httpx.Response(200, json={"train_between_stations": rows})
        if request.url.host == "search.railyatri.in":
            train = {"train_number": "12123", "train_name": "Deccan Queen", "src_stn_code": "CSMT"}
            return httpx.Response(200, json={"success": True, "trains": [train]})
        name = RUNS[request.url.params["start_day"]]
        return page(load_run(name))

    monkeypatch.setattr(main, "datetime", FixedDatetime)
    monkeypatch.setattr(
        main, "RailYatriClient", lambda: RailYatriClient(httpx.MockTransport(handle))
    )
    with TestClient(main.app) as client:
        yield client


def load_run(name):
    return json.loads((FIXTURES / f"{name}.json").read_text())


def page(props):
    data = json.dumps({"props": {"pageProps": props}})
    return httpx.Response(
        200, text=f'<script id="__NEXT_DATA__" type="application/json">{data}</script>'
    )


def test_default_run_is_the_one_on_its_way(api):
    status = api.get("/api/trains/12951/status").json()
    assert (status["state"], status["start_date"]) == ("running", "2026-12-26")


def test_chosen_date(api, upstream):
    status = api.get("/api/trains/12951/status?date=2026-12-25").json()
    assert status["state"] == "arrived"
    assert [call.url.params["start_day"] for call in upstream["calls"]] == ["2"]


@pytest.mark.parametrize("days", [-1, 5])
def test_date_outside_range(api, days):
    chosen = FixedDatetime.now(IST).date() - timedelta(days=days)
    assert api.get(f"/api/trains/12951/status?date={chosen}").status_code == 422


def test_repeat_requests_use_the_cache(api, upstream):
    for _ in range(3):
        api.get("/api/trains/12951/status?date=2026-12-26")
    assert len(upstream["calls"]) == 1


def test_unknown_train(api, upstream):
    upstream["respond"] = lambda _: page({"ltsData": {"success": False}})
    response = api.get("/api/trains/99999/status")
    assert response.status_code == 404
    assert "99999" in response.json()["detail"]


@pytest.mark.parametrize(
    "reply", [httpx.Response(500), httpx.Response(200, text="<html>changed</html>")]
)
def test_upstream_failure_is_reported_and_not_cached(api, upstream, reply):
    upstream["respond"] = lambda _: reply
    assert api.get("/api/trains/12951/status?date=2026-12-26").status_code == 502
    upstream["respond"] = None
    assert api.get("/api/trains/12951/status?date=2026-12-26").status_code == 200


def test_search(api):
    assert api.get("/api/search?q=deccan").json()[0]["number"] == "12123"
    assert api.get("/api/search?q=de").status_code == 422


def test_station_search(api):
    assert api.get("/api/stations?q=pu").json()[0] == {"code": "PUNE", "name": "Pune Jn"}
    assert api.get("/api/stations?q=p").status_code == 422


def test_trains_between_stations(api, upstream):
    found = api.get("/api/trains-between?from=pune&to=csmt&date=2026-12-28").json()
    assert found["from"] == {"code": "PUNE", "name": "Pune Jn"}
    assert [train["number"] for train in found["trains"]] == ["22193", "18519", "22226", "12298"]
    assert upstream["calls"][-1].url.params["dateOfJourney"] == "28-12-2026"


def test_trains_between_stations_defaults_to_today(api):
    assert api.get("/api/trains-between?from=PUNE&to=CSMT").json()["date"] == "2026-12-27"


@pytest.mark.parametrize(
    ("query", "status"),
    [
        ("from=PUNE&to=pune", 422),
        ("from=PUNE&to=NOPE", 404),
        ("from=PUNE&to=CS%26x", 422),
        ("from=PUNE&to=CSMT&date=2026-12-26", 422),
        ("from=PUNE&to=CSMT&date=2027-04-27", 422),
    ],
)
def test_trains_between_stations_rejects(api, query, status):
    assert api.get(f"/api/trains-between?{query}").status_code == status


@pytest.fixture
def built_page(tmp_path):
    (tmp_path / "index.html").write_text("the page")
    return TestClient(Starlette(routes=[Mount("/", main.WebPage(directory=tmp_path, html=True))]))


@pytest.mark.parametrize("path", ["/", "/train/12951"])
def test_page_is_served_for_its_own_addresses(built_page, path):
    assert built_page.get(path).text == "the page"


@pytest.mark.parametrize("path", ["/api/nothing", "/assets/old.js"])
def test_missing_api_and_assets_are_not_the_page(built_page, path):
    assert built_page.get(path).status_code == 404


def test_unknown_api_address_is_not_found(api):
    assert api.get("/api/nothing").status_code == 404


def test_browsers_check_for_a_new_page(built_page):
    for path in ("/", "/train/12951"):
        assert built_page.get(path).headers["cache-control"] == "no-cache"


def test_recent_delays_leave_out_stations_not_reached(api, upstream):
    def respond(request):
        days_ago = request.url.params["start_day"]
        if days_ago == "3":
            return page({"ltsData": {"success": False}})
        return httpx.Response(500) if days_ago == "4" else page(load_run(RUNS[days_ago]))

    upstream["respond"] = respond
    result = api.get("/api/trains/12951/delays").json()
    running, arrived = result["runs"]
    status = api.get("/api/trains/12951/status?date=2026-12-26").json()
    ahead = {stop["code"] for stop in status["stops"] if stop["status"] == "upcoming"}
    assert ahead and not ahead & set(running["delays"])
    assert "NDLS" in arrived["delays"]
    assert result["unchecked"] == 1


@pytest.mark.parametrize(
    ("reply", "status"),
    [(httpx.Response(500), 502), (page({"ltsData": {"success": False}}), 404)],
)
def test_recent_delays_when_no_run_loads(api, upstream, reply, status):
    upstream["respond"] = lambda request: reply
    assert api.get("/api/trains/12951/delays").status_code == status


@pytest.mark.parametrize(
    ("name", "timetables", "detail"),
    [
        ("Test", [], "Train 06221 has no live status and no timetable. Check the number."),
        ("MYS SPECIAL ", [{"valid_from": "2020-01-05"}], "06221 Mys Special has no live status. "),
        ("Mys Special", [{"valid_from": "2099-01-05"}], "Its timetable starts on 5 January 2099."),
    ],
)
def test_says_why_there_is_no_live_status(api, upstream, name, timetables, detail):
    lts = {"success": False, "train_name": name}
    page = {"props": {"pageProps": {"ltsData": lts, "timeTableData": timetables}}}
    html = f'<script id="__NEXT_DATA__" type="application/json">{json.dumps(page)}</script>'
    upstream["respond"] = lambda _: httpx.Response(200, text=html)
    reply = api.get("/api/trains/06221/status")
    assert reply.status_code == 404
    assert detail in reply.json()["detail"]
