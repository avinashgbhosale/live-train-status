"""Client for RailYatri's public train search and live status pages."""

import asyncio
import json
import re
import time
from collections.abc import Awaitable, Callable
from typing import Any

import httpx

STATUS_URL = "https://www.railyatri.in/live-train-status/{number}"
SEARCH_URL = "https://search.railyatri.in/v2/mobile/trainsearch.json"
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/126.0 Safari/537.36"
)
NEXT_DATA = re.compile(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)

STATUS_TTL = 30
SEARCH_TTL = 3600
MAX_CACHE_ENTRIES = 500


class TrainNotFound(Exception):
    pass


class UpstreamError(Exception):
    pass


class RailYatriClient:
    def __init__(self, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self._http = httpx.AsyncClient(
            headers={"User-Agent": USER_AGENT},
            timeout=20,
            follow_redirects=True,
            transport=transport,
        )
        self._cache: dict[tuple, tuple[float, asyncio.Future]] = {}

    async def close(self) -> None:
        await self._http.aclose()

    async def search(self, query: str) -> list[dict[str, Any]]:
        async def load() -> list[dict[str, Any]]:
            response = await self._get(SEARCH_URL, {"q": query})
            try:
                return response.json().get("trains") or []
            except (ValueError, AttributeError) as error:
                raise UpstreamError("Train search returned an unreadable response") from error

        return await self._cached(("search", query.lower()), SEARCH_TTL, load)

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
                raise TrainNotFound(number)
            return page

        return await self._cached(("status", number, days_ago), STATUS_TTL, load)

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

    async def _cached(self, key: tuple, ttl: float, load: Callable[[], Awaitable[Any]]) -> Any:
        """Cache results, and let simultaneous requests for one key share a single fetch."""
        now = time.monotonic()
        entry = self._cache.get(key)
        if entry is None or entry[0] < now:
            if len(self._cache) >= MAX_CACHE_ENTRIES:
                self._cache = {k: v for k, v in self._cache.items() if v[0] >= now}
            if len(self._cache) >= MAX_CACHE_ENTRIES:
                self._cache.pop(next(iter(self._cache)))
            entry = (now + ttl, asyncio.ensure_future(load()))
            self._cache[key] = entry
        try:
            return await asyncio.shield(entry[1])
        except Exception:
            if self._cache.get(key) is entry:
                del self._cache[key]
            raise
