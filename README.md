# Live Train Status

Web app that shows where an Indian train is right now.

- Search by train number or name
- Current position, delay and expected time at the next stop
- Route map with the train on it
- Planned and actual times, platform and delay for every station
- Runs that started in the last 4 days, plus cancelled and diverted trains
- Saved and recent trains, kept in your browser
- Refreshes every minute while the train is running

## Run it

With Python 3.10 or newer:

```
python -m venv .venv
```

Activate it with `.venv\Scripts\activate` on Windows or `source .venv/bin/activate` on macOS and Linux, then:

```
pip install -r requirements.txt
uvicorn app.main:app
```

With Docker:

```
docker build -t live-train-status .
docker run --rm -p 8000:8000 live-train-status
```

Open http://localhost:8000. No API key is needed.

## API

| Request | Returns |
| --- | --- |
| `GET /api/search?q=deccan` | Trains matching a name or number (3 characters or more) |
| `GET /api/trains/12951/status` | The run that is on its way now, otherwise today's run |
| `GET /api/trains/12951/status?date=2026-12-26` | The run that started on that date |

Interactive docs are at `/docs`.

## Where the data comes from

Indian Railways has no open public API for running status. The app reads RailYatri's public search
and live status pages. This is not an official or guaranteed interface: if RailYatri changes its
pages, `app/railyatri.py` needs an update. Responses are cached for 30 seconds so that many viewers
of one train cause one upstream request.

The app suits personal use. Get RailYatri's permission, or switch to a licensed data provider,
before running it as a public or commercial service. Map tiles come from OpenStreetMap.

## Develop

```
pip install -r requirements-dev.txt
pytest
ruff check .
ruff format .
```

`app/railyatri.py` fetches the data, `app/status.py` turns it into the status the page shows, and
`app/static/` is the page itself (plain HTML, CSS and JavaScript, no build step).
