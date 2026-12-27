# Live Train Status

Web app that shows where an Indian train is right now.

- Search by train number or name, or find the direct trains between two stations with live times
- Journeys with one change when there is no direct train, with a warning if the first train often runs too late
- Live board of the trains due at a station, including those running hours late
- Live map of the trains in a district
- Stations near you, found without sending your location anywhere
- Alert before the train reaches your stop, while the site is open
- Trains between stations sorted by departure, arrival or travel time, and limited to a travel class
- Your own two stations first when you open a train from a route
- Current position, delay and expected time at the next stop
- Route map with the train on it
- Planned and actual times, platform and delay for every station
- How late the train was at your stop on its recent runs
- Runs that started in the last 4 days, plus cancelled and diverted trains
- Saved trains with their live status on the home page, kept in your browser
- A filter for long station boards, by train or by where it starts or ends
- Recent routes and stations on the home page, one tap away
- Share a train's status with a link to that run
- Refreshes every minute while the train is running
- Installs on a phone or computer like an app

The [documentation](docs/index.md) has a user guide, how the app works, research, decisions and the
change log.

## Run it

With Docker:

```
docker build -t live-train-status .
docker run --rm -p 8000:8000 live-train-status
```

Without Docker you need Python 3.10 or newer and Node.js 22 or newer. Build the page:

```
cd frontend
npm ci
npm run build
cd ..
python -m venv .venv
```

Activate it with `.venv\Scripts\activate` on Windows or `source .venv/bin/activate` on macOS and Linux, then:

```
pip install -r requirements.txt
uvicorn app.main:app
```

Open http://localhost:8000. No API key is needed.

## API

| Request | Returns |
| --- | --- |
| `GET /api/search?q=deccan` | Trains matching a name or number (3 characters or more) |
| `GET /api/stations?q=pune` | Stations matching a name or code (2 characters or more) |
| `GET /api/stations/PUNE/board` | Trains due at a station, planned from 1 hour ago to 2 hours ahead |
| `GET /api/stations/PUNE/late` | Trains planned up to 8 hours ago that are still to come |
| `GET /api/districts` | Districts with a railway station |
| `GET /api/districts/maharashtra-pune/trains` | Trains in a district now |
| `GET /api/trains-between?from=PUNE&to=CSMT&date=2026-12-28` | Direct trains that day, today if there is no date |
| `GET /api/trains-between/unlisted?from=LKO&to=BSB&date=2026-12-28` | Direct trains that the search leaves out |
| `GET /api/trains-between/one-change?from=PUNE&to=GHY&date=2026-12-28` | Journeys with one change that day |
| `GET /api/trains/12951/status` | The run that is on its way now, otherwise today's run |
| `GET /api/trains/12951/status?date=2026-12-26` | The run that started on that date |

Interactive docs are at `/docs`.

## Where the data comes from

Indian Railways has no open public API for running status. The app reads RailYatri's public search,
timetable, station and live status pages. This is not an official or guaranteed interface: if RailYatri changes its
pages, `app/railyatri.py` needs an update. Live status is cached for 30 seconds so that many
viewers of one train cause one upstream request.

The app suits personal use. Get RailYatri's permission, or switch to a licensed data provider,
before running it as a public or commercial service. Map tiles come from OpenStreetMap.
District boundaries come from geoBoundaries (Pathways Data). `app/districts.json` is made from them and is under the
[Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## Develop

Run the API with `uvicorn app.main:app --reload` and the page with `npm run dev` in `frontend/`. The
page opens on http://localhost:5173, reloads as you edit and sends API calls to port 8000.

| Check | API | Page (in `frontend/`) |
| --- | --- | --- |
| Tests | `pytest` | `npm test` |
| Lint | `ruff check .` | `npm run lint` |
| Format or types | `ruff format .` | `npm run build` |

Install the API's development tools with `pip install -r requirements-dev.txt`.

- `app/railyatri.py` fetches the data. `app/status.py` turns it into a live status,
  `app/journeys.py` into the trains between two stations, `app/connections.py` into journeys with
  one change and `app/board.py` into a station board
- `frontend/src/pages/` and `frontend/src/components/` are the page, built with React and Material UI
- `docs/` is the documentation site. Add an entry to `docs/changelog.md` in every pull request, and
  preview the site with `pip install -r requirements-docs.txt` and `mkdocs serve -a localhost:8001`
