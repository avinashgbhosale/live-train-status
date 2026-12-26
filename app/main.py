import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Annotated, Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi import Path as PathParam
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response
from starlette.types import Scope

from app.journeys import MAX_DAYS_AHEAD, build_journeys, tidy_stations
from app.railyatri import RailYatriClient, TrainNotFound, UpstreamError
from app.status import IST, MAX_DAYS_AGO, WEEKDAYS, build_status, tidy_search_result

PAGE = Path(__file__).parent.parent / "frontend" / "dist"
LATE_RUNNING_ALLOWANCE = timedelta(hours=12)
STATION_CODE = r"^[A-Za-z]{1,8}$"


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.client = RailYatriClient()
    yield
    await app.state.client.close()


app = FastAPI(title="Live Train Status", lifespan=lifespan)


@app.exception_handler(UpstreamError)
async def upstream_error(_: Request, error: UpstreamError) -> JSONResponse:
    return JSONResponse({"detail": f"{error}. Please try again in a minute."}, status_code=502)


@app.exception_handler(TrainNotFound)
async def train_not_found(_: Request, error: TrainNotFound) -> JSONResponse:
    return JSONResponse(
        {"detail": f"Train {error} was not found or no longer runs."}, status_code=404
    )


@app.get("/api/search")
async def search(
    request: Request, q: Annotated[str, Query(min_length=3, max_length=60)]
) -> list[dict[str, Any]]:
    trains = await request.app.state.client.search(q.strip())
    return [tidy_search_result(train) for train in trains[:20]]


@app.get("/api/stations")
async def stations(
    request: Request, q: Annotated[str, Query(min_length=2, max_length=60)]
) -> list[dict[str, str]]:
    return tidy_stations(await request.app.state.client.stations(q.strip()))[:20]


@app.get("/api/trains-between")
async def trains_between(
    request: Request,
    origin: Annotated[str, Query(alias="from", pattern=STATION_CODE)],
    destination: Annotated[str, Query(alias="to", pattern=STATION_CODE)],
    day: Annotated[date | None, Query(alias="date")] = None,
) -> dict[str, Any]:
    client: RailYatriClient = request.app.state.client
    today = datetime.now(IST).date()
    day = day or today
    if not 0 <= (day - today).days <= MAX_DAYS_AHEAD:
        raise HTTPException(422, f"Choose a date from today to {MAX_DAYS_AHEAD} days ahead.")
    if origin.upper() == destination.upper():
        raise HTTPException(422, "Choose two different stations.")
    start, end = await asyncio.gather(
        find_station(client, origin.upper()), find_station(client, destination.upper())
    )
    rows = await client.journeys(start["code"], end["code"], day)
    return {
        "from": start,
        "to": end,
        "date": day.isoformat(),
        "trains": build_journeys(rows, day, start, end),
    }


async def find_station(client: RailYatriClient, code: str) -> dict[str, str]:
    for place in tidy_stations(await client.stations(code)):
        if place["code"] == code:
            return place
    raise HTTPException(404, f"There is no station with the code {code}.")


@app.get("/api/trains/{number}/status")
async def train_status(
    request: Request,
    number: Annotated[str, PathParam(pattern=r"^\d{5}$")],
    start_date: Annotated[date | None, Query(alias="date")] = None,
) -> dict[str, Any]:
    client: RailYatriClient = request.app.state.client
    now = datetime.now(IST)
    if start_date is None:
        return await current_run(client, number, now)
    days_ago = (now.date() - start_date).days
    if not 0 <= days_ago <= MAX_DAYS_AGO:
        raise HTTPException(422, f"Choose a start date within the last {MAX_DAYS_AGO} days.")
    return build_status(await client.status(number, days_ago), now)


async def current_run(client: RailYatriClient, number: str, now: datetime) -> dict[str, Any]:
    """Today's run once it has started, otherwise an earlier run that is still on its way."""
    page = await client.status(number, 0)
    today = build_status(page, now)
    if today["state"] in ("running", "arrived"):
        return today

    journey = timedelta(minutes=page["ltsData"].get("journey_time") or 0)
    planned_start = datetime.strptime(page["ltsData"]["std"], "%Y-%m-%d %H:%M").replace(tzinfo=IST)
    for days_ago in range(1, MAX_DAYS_AGO + 1):
        started = planned_start - timedelta(days=days_ago)
        if started + journey + LATE_RUNNING_ALLOWANCE < now:
            break
        if today["run_days"] and WEEKDAYS[started.weekday()] not in today["run_days"]:
            continue
        run = build_status(await client.status(number, days_ago), now)
        if run["state"] == "running" and not run["stale"]:
            return run
    return today


class WebPage(StaticFiles):
    """Serves the built page, which does its own routing for addresses such as /train/12951."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as error:
            is_page = not path.startswith(("api/", "assets/"))
            if error.status_code != 404 or not is_page:
                raise
            return await super().get_response("index.html", scope)


# Without a build the API still works on its own, for example behind the Vite dev server.
if PAGE.is_dir():
    app.mount("/", WebPage(directory=PAGE, html=True), name="page")
