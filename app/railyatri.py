"""Client for RailYatri's public search, timetables, station pages and live status."""

import asyncio
import json
import re
import time
from collections.abc import Awaitable, Callable
from datetime import date
from typing import Any

import httpx

STATUS_URL = "https://www.railyatri.in/live-train-status/{number}"
SEARCH_URL = "https://search.railyatri.in/v2/mobile/trainsearch.json"
STATION_URL = "https://www.railyatri.in/stations/x-{code}"
STATION_SEARCH_URL = "https://api.railyatri.in/api/common_city_station_search.json"
JOURNEYS_URL = "https://trainticketapi.railyatri.in/api/trains-between-station-with-sa.json"
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0 Safari/537.36"
)
NEXT_DATA = re.compile(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)

STATUS_TTL = 30
SEARCH_TTL = 3600
STATION_PAGE_TTL = 6 * 3600
MAX_CACHE_ENTRIES = 500
# Kept apart, as these are small and one page can need many, while a status page takes over half a
# megabyte.
JOURNEY_DAY = "journey day"
JOURNEYS = "journeys"
TRIP = "trip"
MAX_SMALL_ENTRIES = {JOURNEY_DAY: 20_000, JOURNEYS: 2_000, TRIP: 20_000}
# For all visitors together. Pages that look up many trains leave some connections free, so that
# opening a single train does not wait for them.
MAX_CONNECTIONS = 24
MAX_BULK_LOOKUPS = 16

# Rows also carry seat availability, which is over 90% of the reply and not worth caching.
JOURNEY_FIELDS = [
    "train_number", "train_name", "from", "from_station_name", "from_std", "from_day",
    "to", "to_station_name", "duration_min", "distance", "run_days",
    "train_from", "journey_class",
]  # fmt: skip


class TrainNotFound(Exception):
    """No live status. The name and the first day of the timetable are given if they are known."""

    def __init__(self, number: str, name: str | None = None, starts: str | None = None) -> None:
        super().__init__(number)
        self.name = name
        self.starts = starts


class UpstreamError(Exception):
    pass


class RailYatriClient:
    def __init__(self, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self._http = httpx.AsyncClient(
            headers={"User-Agent": USER_AGENT},
            timeout=20,
            limits=httpx.Limits(max_connections=MAX_CONNECTIONS),
            follow_redirects=True,
            transport=transport,
        )
        self.bulk_lookups = asyncio.Semaphore(MAX_BULK_LOOKUPS)
        self._cache: dict[tuple, tuple[float, asyncio.Future]] = {}
        self._small: dict[str, dict[tuple, tuple[float, asyncio.Future]]] = {
            kind: {} for kind in MAX_SMALL_ENTRIES
        }

    async def close(self) -> None:
        await self._http.aclose()

    async def search(self, query: str) -> list[dict[str, Any]]:
        async def load() -> list[dict[str, Any]]:
            response = await self._get(SEARCH_URL, {"q": query})
            try:
                return response.json().get("trains") or []
            except (ValueError, AttributeError) as error:
                raise UpstreamError("Train search returned an unreadable response") from error

        return await self.cached(("search", query.lower()), SEARCH_TTL, load)

    async def stations(self, query: str) -> list[dict[str, Any]]:
        async def load() -> list[dict[str, Any]]:
            response = await self._get(STATION_SEARCH_URL, {"hide_city": "true", "q": query})
            try:
                return response.json().get("items") or []
            except (ValueError, AttributeError) as error:
                raise UpstreamError("Station search returned an unreadable response") from error

        return await self.cached(("stations", query.lower()), SEARCH_TTL, load)

    async def station_page(self, code: str) -> str:
        """The page listing every train that calls at a station, or nothing if there is none.

        For some stations, such as Jhansi, RailYatri redirects to a page about something else.
        """

        async def load() -> str:
            try:
                response = await self._get(STATION_URL.format(code=code.lower()), {})
                return response.text if "/stations/" in response.url.path else ""
            except UpstreamError as error:
                cause = error.__cause__
                if isinstance(cause, httpx.HTTPStatusError) and cause.response.status_code == 404:
                    return ""
                raise

        return await self.cached(("station page", code), STATION_PAGE_TTL, load)

    async def journeys(self, origin: str, destination: str, day: date) -> list[dict[str, Any]]:
        """Timetable rows for trains leaving `origin` for `destination` on `day`."""

        async def load() -> list[dict[str, Any]]:
            params = {"from": origin, "to": destination, "dateOfJourney": f"{day:%d-%m-%Y}"}
            response = await self._get(JOURNEYS_URL, params)
            try:
                rows = response.json()["train_between_stations"] or []
                return [{field: row.get(field) for field in JOURNEY_FIELDS} for row in rows]
            except (ValueError, KeyError, TypeError, AttributeError) as error:
                raise UpstreamError("Timetable returned an unreadable response") from error

        return await self.cached((JOURNEYS, origin, destination, day), SEARCH_TTL, load)

    async def status(self, number: str, days_ago: int) -> dict[str, Any]:
        """Raw page data (`ltsData` and `timeTableData`) for the run that started `days_ago`."""

        async def load() -> dict[str, Any]:
            response = await self._get(STATUS_URL.format(number=number), {"start_day": days_ago})
            match = NEXT_DATA.search(response.text)
            try:
                page = json.loads(match.group(1))["props"]["pageProps"]
                found = page["ltsData"]["success"]
            except (AttributeError, KeyError, TypeError, ValueError) as error:
                raise UpstreamError("Live status page could not be read") from error
            if not found:
                timetables = page.get("timeTableData") or [{}]
                raise TrainNotFound(
                    number, page["ltsData"].get("train_name"), timetables[0].get("valid_from")
                )
            return page

        return await self.cached(("status", number, days_ago), STATUS_TTL, load)

    async def _get(self, url: str, params: dict[str, Any]) -> httpx.Response:
        for attempt in range(2):
            try:
                response = await self._http.get(url, params=params)
                response.raise_for_status()
                return response
            except httpx.HTTPError as error:
                if attempt:
                    raise UpstreamError("Live data source is not responding") from error
        raise AssertionError("unreachable")

    async def cached(self, key: tuple, ttl: float, load: Callable[[], Awaitable[Any]]) -> Any:
        """Cache results, and let simultaneous requests for one key share a single fetch."""
        now = time.monotonic()
        cache = self._small.get(key[0], self._cache)
        entry = cache.get(key)
        if entry is None or entry[0] < now:
            if len(cache) >= MAX_SMALL_ENTRIES.get(key[0], MAX_CACHE_ENTRIES):
                for old in [k for k, v in cache.items() if v[0] < now] or [next(iter(cache))]:
                    del cache[old]
            entry = (now + ttl, asyncio.ensure_future(load()))
            cache[key] = entry
        try:
            return await asyncio.shield(entry[1])
        except Exception:
            if cache.get(key) is entry:
                del cache[key]
            raise
