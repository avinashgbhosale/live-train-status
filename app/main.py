import asyncio
from collections.abc import AsyncIterator, Awaitable, Iterable
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Annotated, Any, TypeVar

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi import Path as PathParam
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response
from starlette.types import Scope

from app.board import (
    BOARD_WINDOW,
    LATE_WINDOW,
    board_row,
    due_calls,
    find_stop,
    journey_day,
    order,
    parse_calls,
    still_to_come,
    timetable_calls,
)
from app.connections import JUNCTIONS, change_days, join
from app.districts import (
    calls_in_district,
    days_since_start,
    load_districts,
    place_train,
    planned_minutes,
)
from app.journeys import (
    LOOK_BACK,
    MAX_DAYS_AHEAD,
    build_journeys,
    due_journeys,
    find_trip,
    live_times,
    may_call_on,
    tidy_stations,
    trip_on,
)
from app.railyatri import JOURNEY_DAY, TRIP, RailYatriClient, TrainNotFound, UpstreamError
from app.status import (
    IST,
    MAX_DAYS_AGO,
    WEEKDAYS,
    build_status,
    delays_of,
    tidy_name,
    tidy_search_result,
)

T = TypeVar("T")

PAGE = Path(__file__).parent.parent / "frontend" / "dist"
LATE_RUNNING_ALLOWANCE = timedelta(hours=12)
STATION_CODE = r"^[A-Za-z]{1,8}$"
BOARD_TTL = 120
DISTRICT_TTL = 180
JOURNEY_DAY_TTL = 24 * 3600
MAX_LOOKUPS = 8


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
    return JSONResponse({"detail": not_found_text(error)}, status_code=404)


def not_found_text(error: TrainNotFound) -> str:
    if not error.starts:
        # The name is not used here, as RailYatri makes one up for numbers that do not exist.
        return (
            f"Train {error} has no live status and no timetable. Check the number. "
            "If it is a special train, it may not run."
        )
    train = f"{error} {tidy_name(error.name)}"
    starts = date.fromisoformat(error.starts)
    if starts > datetime.now(IST).date():
        return f"{train} has no live status yet. Its timetable starts on {starts:%-d %B %Y}."
    return f"{train} has no live status. Check with the station or call 139."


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


@app.get("/api/stations/{code}/board")
async def station_board(
    request: Request, code: Annotated[str, PathParam(pattern=STATION_CODE)]
) -> dict[str, Any]:
    client: RailYatriClient = request.app.state.client
    place = await find_station(client, code.upper())

    async def load() -> dict[str, Any]:
        return await build_board(client, place, datetime.now(IST))

    return await client.cached(("board", place["code"]), BOARD_TTL, load)


@app.get("/api/stations/{code}/late")
async def late_trains(
    request: Request, code: Annotated[str, PathParam(pattern=STATION_CODE)]
) -> dict[str, Any]:
    """Trains too late for the board that are still to come. Slower, so the board does not wait."""
    client: RailYatriClient = request.app.state.client
    place = await find_station(client, code.upper())

    async def load() -> dict[str, Any]:
        now = datetime.now(IST)
        late = await build_board(client, place, now, LATE_WINDOW)
        return {**late, "trains": [row for row in late["trains"] if still_to_come(row, now)]}

    return await client.cached(("late", place["code"]), BOARD_TTL, load)


async def build_board(
    client: RailYatriClient,
    place: dict[str, str],
    now: datetime,
    window: tuple[timedelta, timedelta] = BOARD_WINDOW,
) -> dict[str, Any]:
    """Trains planned in a window. `unchecked` counts those whose status did not load."""
    page = await client.station_page(place["code"])
    if page:
        due = [
            (call["number"], moment) for call, moment in due_calls(parse_calls(page), now, window)
        ]
    else:
        due = await calls_from_timetables(client, place["code"], now, window)
    rows, unchecked = await look_up_all(
        client, (call_at(client, number, place["code"], moment, now) for number, moment in due)
    )
    return {
        "station": place,
        "updated_at": now.isoformat(timespec="seconds"),
        "trains": sorted((row for row in rows if row), key=order),
        "unchecked": unchecked,
        "complete": bool(page),
    }


async def calls_from_timetables(
    client: RailYatriClient, code: str, now: datetime, window: tuple[timedelta, timedelta]
) -> list[tuple[str, datetime]]:
    """For a station without a page: trains between it and the large stations. Misses some."""
    days = {(now + edge).date() for edge in window}
    # Trains from far away left the day before.
    earlier = days | {day - timedelta(days=1) for day in days}
    others = [junction for junction in JUNCTIONS if junction != code]

    async def load(origin: str, destination: str, day: date) -> dict[str, datetime]:
        rows = await client.journeys(origin, destination, day)
        return timetable_calls(rows, code, day, now, window)

    found, _ = await look_up_all(
        client,
        [load(code, other, day) for other in others for day in sorted(days)]
        + [load(other, code, day) for other in others for day in sorted(earlier)],
    )
    return list({number: moment for calls in found for number, moment in calls.items()}.items())


async def look_up_all(
    client: RailYatriClient,
    lookups: Iterable[Awaitable[T]],
) -> tuple[list[T | None], int]:
    """Runs a few at a time, also across visitors.

    Returns the replies and how many failed, unless every one failed.
    """
    limit = asyncio.Semaphore(MAX_LOOKUPS)

    async def look_up(lookup: Awaitable[T]) -> T | None:
        async with limit, client.bulk_lookups:
            try:
                return await lookup
            except TrainNotFound:
                return None

    results = await asyncio.gather(*map(look_up, lookups), return_exceptions=True)
    failures = [result for result in results if isinstance(result, BaseException)]
    for failure in failures:
        if not isinstance(failure, UpstreamError) or len(failures) == len(results):
            raise failure
    return [result for result in results if not isinstance(result, BaseException)], len(failures)


async def call_at(
    client: RailYatriClient, number: str, code: str, moment: datetime, now: datetime
) -> dict[str, Any] | None:
    """The board line for the run of a train that is planned at a station at `moment`."""

    async def find_journey_day() -> int | None:
        status = build_status(await client.status(number, 0), now)
        stop = find_stop(status, code)
        return journey_day(status, stop) if stop else None

    day = await client.cached((JOURNEY_DAY, number, code), JOURNEY_DAY_TTL, find_journey_day)
    if day is None:
        return None
    days_ago = (now.date() - moment.date()).days + day
    if not 0 <= days_ago <= MAX_DAYS_AGO:
        return None
    status = build_status(await client.status(number, days_ago), now)
    stop = find_stop(status, code)
    return board_row(status, stop) if stop else None


@app.get("/api/trains-between")
async def trains_between(
    request: Request,
    origin: Annotated[str, Query(alias="from", pattern=STATION_CODE)],
    destination: Annotated[str, Query(alias="to", pattern=STATION_CODE)],
    day: Annotated[date | None, Query(alias="date")] = None,
) -> dict[str, Any]:
    client: RailYatriClient = request.app.state.client
    return await find_journeys(client, origin.upper(), destination.upper(), journey_date(day))


@app.get("/api/trains-between/one-change")
async def one_change(
    request: Request,
    origin: Annotated[str, Query(alias="from", pattern=STATION_CODE)],
    destination: Annotated[str, Query(alias="to", pattern=STATION_CODE)],
    day: Annotated[date | None, Query(alias="date")] = None,
) -> dict[str, Any]:
    """Timetable journeys with one change at a large station. Slow, so only for when it is asked."""
    client: RailYatriClient = request.app.state.client
    day = journey_date(day)
    start, end = await find_ends(client, origin.upper(), destination.upper())

    async def leg(first: str, last: str, leaves: date) -> list[dict[str, Any]]:
        rows = await client.journeys(first, last, leaves)
        return build_journeys(rows, leaves, start, end)

    async def to_junction(code: str) -> tuple[str, list[dict[str, Any]]]:
        return code, await leg(start["code"], code, day)

    async def load() -> dict[str, Any]:
        junctions = [code for code in JUNCTIONS if code not in (start["code"], end["code"])]
        first, failed = await look_up_all(client, map(to_junction, junctions))
        second, failed_onward = await look_up_all(
            client,
            (
                leg(code, end["code"], leaves)
                for code, trains in first
                for leaves in sorted(change_days(trains))
            ),
        )
        return {
            "from": start,
            "to": end,
            "date": day.isoformat(),
            "journeys": join(
                [train for _, trains in first for train in trains],
                [train for trains in second for train in trains],
                datetime.now(IST),
            ),
            "unchecked": failed + failed_onward,
        }

    key = ("one change", start["code"], end["code"], day)
    return await client.cached(key, BOARD_TTL, load)


@app.get("/api/districts")
def districts() -> list[dict[str, str]]:
    return [
        {"id": key, "name": district["name"], "state": district["state"]}
        for key, district in load_districts().items()
    ]


def find_district(key: str) -> dict[str, Any]:
    district = load_districts().get(key)
    if not district:
        raise HTTPException(404, "That district was not found, or it has no railway station.")
    return district


@app.get("/api/districts/{key}")
def district_outline(key: str) -> dict[str, Any]:
    district = find_district(key)
    return {"id": key, **{field: district[field] for field in ("name", "state", "outline")}}


@app.get("/api/districts/{key}/trains")
async def district_trains(request: Request, key: str) -> dict[str, Any]:
    """Trains in a district now. Slow the first time, as it checks each train due there."""
    client: RailYatriClient = request.app.state.client
    district = find_district(key)
    codes = set(district["stations"])

    async def load() -> dict[str, Any]:
        now = datetime.now(IST)
        today = now.date()

        async def station_calls(code: str) -> list[tuple[str, str, datetime]]:
            calls = parse_calls(await client.station_page(code))
            return [(number, code, moment) for number, moment in calls_in_district(calls, now)]

        async def find(number: str, calls: list[tuple[str, datetime]]) -> list[dict[str, Any]]:
            async def find_days() -> dict[str, int]:
                planned = planned_minutes(await client.status(number, 0), today, codes)
                return {code: minutes // 1440 for code, minutes in planned.items()}

            days = await client.cached((JOURNEY_DAY, number, key), JOURNEY_DAY_TTL, find_days)
            found = []
            for days_ago in days_since_start(calls, days, today) & set(range(MAX_DAYS_AGO + 1)):
                try:
                    page = await client.status(number, days_ago)
                except TrainNotFound:
                    continue
                status = build_status(page, now)
                planned = planned_minutes(page, today - timedelta(days=days_ago), codes)
                found.append(place_train(status, planned, district["outline"], now))
            return [train for train in found if train]

        lists, stations_unchecked = await look_up_all(client, map(station_calls, sorted(codes)))
        due: dict[str, list[tuple[str, datetime]]] = {}
        for number, code, moment in (call for calls in lists if calls for call in calls):
            due.setdefault(number, []).append((code, moment))
        found, unchecked = await look_up_all(client, (find(*item) for item in due.items()))
        trains = sorted(
            (train for some in found if some for train in some),
            key=lambda train: (train["number"], train["start_date"]),
        )
        return {
            "updated_at": now.isoformat(timespec="seconds"),
            "trains": [train for train in trains if train["position"]],
            "unreported": [train for train in trains if not train["position"]],
            "unchecked": unchecked,
            "stations_unchecked": stations_unchecked,
        }

    return await client.cached(("district", key), DISTRICT_TTL, load)


def journey_date(day: date | None) -> date:
    today = datetime.now(IST).date()
    day = day or today
    if not 0 <= (day - today).days <= MAX_DAYS_AHEAD:
        raise HTTPException(422, f"Choose a date from today to {MAX_DAYS_AHEAD} days ahead.")
    return day


@app.get("/api/trains-between/live")
async def live_trains_between(
    request: Request,
    origin: Annotated[str, Query(alias="from", pattern=STATION_CODE)],
    destination: Annotated[str, Query(alias="to", pattern=STATION_CODE)],
) -> dict[str, Any]:
    """Live times by train number for today's trains that are due around now.

    `yesterday` lists whole trains, since they are not in today's timetable. A daily train can be in
    both. It is null if that timetable did not load.
    """
    client: RailYatriClient = request.app.state.client
    now = datetime.now(IST)

    async def load() -> dict[str, Any]:
        found = await find_journeys(client, origin.upper(), destination.upper(), now.date())
        before: list[dict[str, Any]] | None = []
        yesterday = (now - LOOK_BACK).date()
        if yesterday < now.date():
            try:
                rows = await client.journeys(found["from"]["code"], found["to"]["code"], yesterday)
                before = build_journeys(rows, yesterday, found["from"], found["to"])
            except UpstreamError:
                before = None

        async def look_up(journey: dict[str, Any]) -> dict[str, Any] | None:
            days_ago = (now.date() - date.fromisoformat(journey["start_date"])).days
            status = build_status(await client.status(journey["number"], days_ago), now)
            live = live_times(status, journey)
            return live and {**journey, "live": live}

        due = due_journeys((before or []) + found["trains"], now)
        rows, unchecked = await look_up_all(client, map(look_up, due))
        today, late = {}, []
        for row in filter(None, rows):
            if row["departs"][:10] == found["date"]:
                today[row["number"]] = row["live"]
            elif still_to_come(row["live"], now):
                late.append(row)
        return {
            "date": found["date"],
            "trains": today,
            "yesterday": None if before is None else late,
            "unchecked": unchecked,
        }

    key = ("live between", origin.upper(), destination.upper(), now.date())
    return await client.cached(key, BOARD_TTL, load)


@app.get("/api/trains-between/unlisted")
async def unlisted_trains(
    request: Request,
    origin: Annotated[str, Query(alias="from", pattern=STATION_CODE)],
    destination: Annotated[str, Query(alias="to", pattern=STATION_CODE)],
    day: Annotated[date | None, Query(alias="date")] = None,
) -> dict[str, Any]:
    """Trains that the timetable search leaves out, found in the lists of trains at both stations.

    Slower, so the search does not wait. `complete` is false if a station has no such list.
    """
    client: RailYatriClient = request.app.state.client
    day = journey_date(day)
    start, end = await find_ends(client, origin.upper(), destination.upper())
    codes = start["code"], end["code"]

    async def look_up_trip(number: str) -> dict[str, Any] | None:
        async def load_trip() -> dict[str, Any] | None:
            page = await client.status(number, 0)
            status = build_status(page, datetime.now(IST))
            return find_trip(status, page.get("timeTableData") or [], *codes)

        trip = await client.cached((TRIP, number, *codes), JOURNEY_DAY_TTL, load_trip)
        return trip and trip_on(trip, day, start, end)

    async def load() -> dict[str, Any]:
        now = datetime.now(IST)
        pages = await asyncio.gather(*map(client.station_page, codes))
        first, last = (
            {call["number"]: call for call in parse_calls(page) if may_call_on(call, day)}
            for page in pages
        )
        listed = await asyncio.gather(
            client.journeys(*codes, day), client.journeys(*reversed(codes), day)
        )
        known = {row["train_number"] for rows in listed for row in rows}
        found, unchecked = await look_up_all(
            client, map(look_up_trip, sorted((first.keys() & last.keys()) - known))
        )
        trains = [journey for journey in found if journey]

        async def look_up_live(journey: dict[str, Any]) -> tuple[str, dict[str, Any] | None]:
            days_ago = (now.date() - date.fromisoformat(journey["start_date"])).days
            status = build_status(await client.status(journey["number"], days_ago), now)
            return journey["number"], live_times(status, journey)

        due = due_journeys(trains, now) if day == now.date() else []
        try:
            live, not_live = await look_up_all(client, map(look_up_live, due))
        except UpstreamError:
            live, not_live = [], len(due)
        times = dict(filter(None, live))
        return {
            "date": day.isoformat(),
            "trains": [{**journey, "live": times.get(journey["number"])} for journey in trains],
            "unchecked": unchecked,
            "without_live": not_live,
            "complete": all(pages),
        }

    return await client.cached(("unlisted", *codes, day), BOARD_TTL, load)


async def find_journeys(
    client: RailYatriClient, origin: str, destination: str, day: date
) -> dict[str, Any]:
    start, end = await find_ends(client, origin, destination)
    rows = await client.journeys(start["code"], end["code"], day)
    return {
        "from": start,
        "to": end,
        "date": day.isoformat(),
        "trains": build_journeys(rows, day, start, end),
    }


async def find_ends(
    client: RailYatriClient, origin: str, destination: str
) -> tuple[dict[str, str], dict[str, str]]:
    if origin == destination:
        raise HTTPException(422, "Choose two different stations.")
    return await asyncio.gather(find_station(client, origin), find_station(client, destination))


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


@app.get("/api/trains/{number}/delays")
async def recent_delays(
    request: Request, number: Annotated[str, PathParam(pattern=r"^\d{5}$")]
) -> dict[str, Any]:
    """Minutes late at each station on earlier runs. `unchecked` counts runs that did not load."""
    client: RailYatriClient = request.app.state.client
    now = datetime.now(IST)
    results = await asyncio.gather(
        *(client.status(number, days_ago) for days_ago in range(1, MAX_DAYS_AGO + 1)),
        return_exceptions=True,
    )
    failures = [result for result in results if isinstance(result, BaseException)]
    for failure in failures:
        # RailYatri also answers "not found" for single days on which a known train did not run.
        known = isinstance(failure, (UpstreamError, TrainNotFound))
        if not known or len(failures) == len(results):
            raise failure
    statuses = [build_status(result, now) for result in results if isinstance(result, dict)]
    return {
        "runs": [delays_of(status) for status in statuses if status["state"] != "not_running"],
        "unchecked": sum(isinstance(failure, UpstreamError) for failure in failures),
    }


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
        response = await self.find_file(path, scope)
        if not path.startswith("assets/"):
            # Without this a browser may show the previous version after an update.
            response.headers["Cache-Control"] = "no-cache"
        return response

    async def find_file(self, path: str, scope: Scope) -> Response:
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
