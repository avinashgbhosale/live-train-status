# How it works

```mermaid
flowchart LR
    Page["Page<br/>React, Material UI"] -->|/api| API["API<br/>FastAPI"]
    API --> Cache["Cache<br/>in memory"]
    Cache --> RY["RailYatri<br/>search, timetable, live pages"]
    Page --> OSM["OpenStreetMap<br/>map tiles"]
```

One server does everything: it answers `/api` requests and serves the built page.

## Server

| File | Job |
| --- | --- |
| `app/main.py` | Requests, input checks and choosing the current run |
| `app/railyatri.py` | The only file that contacts RailYatri; retries and caches |
| `app/status.py` | Turns a live page into the status shown |
| `app/journeys.py` | Turns timetable rows into the trains between two stations |

A different data provider would replace `railyatri.py` and change the two files that read its data.
The page would stay as it is.

**Caching.** Live status is kept for 30 seconds; searches and timetables for one hour. Identical
requests that arrive together share one fetch. Errors are not cached.

**Failures.** A failed request is tried once more. If that fails too, or the reply cannot be read, the
API answers 502 and the page says so. A page that already shows a status keeps it and adds a warning.

## Choosing the current run

Without a date, the API returns today's run if it has started. Otherwise it looks back for an earlier
run that is still moving, allowing for up to 12 hours of delay, and returns that. If there is none, it
returns today's run as not started.

## Times

RailYatri reports actual times as a clock time without a date. The app takes the date that puts that
time closest to the planned time plus the reported delay, which keeps late trains right across
midnight.

## Page

Code is in `frontend/src`: `pages/` has one file per page and `components/` has the parts they share.
React Query loads data and handles the one-minute refresh.

| Address | Shows |
| --- | --- |
| `/` | Search, saved, recent and popular trains |
| `/train/12951?date=2026-12-26` | One run of a train |
| `/between/PUNE/CSMT?date=2026-12-28` | Trains between two stations |

## Tests

Automatic tests use saved RailYatri replies, so they never contact RailYatri. Each pull request also
builds the page, the Docker image and these documents. Before a merge, the changed screens are tested in
a browser with live trains, on desktop and at phone width.
