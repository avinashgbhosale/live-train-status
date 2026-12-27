import asyncio

from app import railyatri
from app.main import look_up_all
from app.railyatri import JOURNEY_DAY, RailYatriClient


def test_visitors_share_one_limit_on_requests(monkeypatch):
    busy = most = 0

    async def answer(reader, writer):
        nonlocal busy, most
        while await reader.readline():
            while await reader.readline() != b"\r\n":
                pass
            busy += 1
            most = max(most, busy)
            await asyncio.sleep(0.02)
            busy -= 1
            writer.write(b"HTTP/1.1 200 OK\r\nContent-Length: 13\r\n\r\n" + b'{"trains":[]}')
        writer.close()

    async def search_all():
        server = await asyncio.start_server(answer, "127.0.0.1")
        port = server.sockets[0].getsockname()[1]
        monkeypatch.setattr(railyatri, "SEARCH_URL", f"http://127.0.0.1:{port}/")
        client = RailYatriClient()
        replies = await asyncio.gather(*(client.search(f"train {n}") for n in range(50)))
        await client.close()
        server.close()
        return replies

    assert asyncio.run(search_all()) == [[]] * 50
    assert most == railyatri.MAX_CONNECTIONS


def test_large_pages_do_not_push_out_journey_days(monkeypatch):
    monkeypatch.setattr(railyatri, "MAX_CACHE_ENTRIES", 3)
    loaded = []

    async def look_up():
        client = RailYatriClient()

        async def get(*key):
            async def load():
                loaded.append(key)

            await client.cached(key, 60, load)

        await get(JOURNEY_DAY, "12951", "NDLS")
        for number in range(5):
            await get("status", number, 0)
        await get(JOURNEY_DAY, "12951", "NDLS")
        await get("status", 4, 0)
        await get("status", 0, 0)
        await client.close()

    asyncio.run(look_up())
    assert loaded == [
        (JOURNEY_DAY, "12951", "NDLS"),
        *(("status", n, 0) for n in range(5)),
        ("status", 0, 0),
    ]


def test_many_lookups_leave_connections_free():
    busy = most = 0

    async def look_up():
        nonlocal busy, most
        busy += 1
        most = max(most, busy)
        await asyncio.sleep(0.01)
        busy -= 1

    async def open_boards():
        client = RailYatriClient()
        boards = (look_up_all(client, [look_up() for _ in range(20)]) for _ in range(5))
        await asyncio.gather(*boards)
        await client.close()

    asyncio.run(open_boards())
    assert most == railyatri.MAX_BULK_LOOKUPS < railyatri.MAX_CONNECTIONS
