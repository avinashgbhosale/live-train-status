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
| `app/connections.py` | Joins two timetables into journeys with one change |
| `app/board.py` | Works out which trains are due at a station |
| `app/districts.py` | Works out which trains are in a district |

A different data provider would replace `railyatri.py` and change the four files that read its data.
The page would stay as it is.

**Caching.** Live status is kept for 30 seconds, station boards for two minutes, searches and
timetables for one hour, and station pages for six hours. A station without a page needs about 120 timetables, so timetables have their own space in the cache. Identical
requests that arrive together share one fetch. Errors are not cached.

**Limits.** All visitors together make at most 24 requests to RailYatri at a time. Pages that look up many
trains, such as station boards, use at most 16 of them, so opening one train does not wait for them. There
is no limit on how often one visitor may ask.

**Failures.** A failed request is tried once more. If that fails too, or the reply cannot be read, the
API answers 502 and the page says so. A page that already shows a status keeps it and adds a warning.

## Choosing the current run

Without a date, the API returns today's run if it has started. Otherwise it looks back for an earlier
run that is still moving, allowing for up to 12 hours of delay, and returns that. If there is none, it
returns today's run as not started.

## Arrival alert

The alert runs in the browser and nothing about it is stored on the server. It is kept in local storage,
so it survives a reload. `AlertBar` is on every page: it loads the train's status every minute, also in a
background tab, and compares the expected arrival with the clock every ten seconds. The rules are in
`checkAlert` in `frontend/src/stopAlert.ts`. With several tabs open, a browser lock lets only one of them
sound. Locks need https or localhost; elsewhere each tab sounds.

## Installed app

`frontend/public/manifest.json` and `sw.js`, the service worker, make the site installable. The service
worker saves the page and its files so that it opens offline. It never saves `/api` replies, because an
old position would look like a live one. It also shows notifications, since Android does not let a page
do that itself.

An open page is always loaded from the server first, so a new version shows at the next visit.

## Building a station board

1. The station's page lists every train that calls there. Those planned from one hour ago to two hours
   ahead are kept.
2. Each train's live status is loaded, at most eight at a time. The first lookup also shows on which
   day of its journey the train reaches this station, which decides the run to use.
3. Trains that do not run that day or have left are dropped.

The page then asks for `/late`, which does the same for trains planned up to eight hours ago and keeps
only those reported to be at the station or still on their way. A train whose expected time passed over
an hour ago is left out, because it has more likely left without a report.

A train whose status fails to load is counted in `unchecked`, and the page says how many are missing. If
none load, the API answers 502.

## Times

RailYatri reports actual times as a clock time without a date. The app takes the date that puts that
time closest to the planned time plus the reported delay, which keeps late trains right across
midnight.

## Page

Code is in `frontend/src`: `pages/` has one file per page and `components/` has the parts they share.
React Query loads data and handles the one-minute refresh.

| Address | Shows |
| --- | --- |
| `/` | Search, recent routes and stations, saved, recent and popular trains |
| `/train/12951?date=2026-12-26` | One run of a train |
| `/station/NDLS` | Trains due at a station |
| `/between/PUNE/CSMT?date=2026-12-28` | Trains between two stations |
| `/district/maharashtra-pune` | Map and list of the trains in a district |

## Tests

Automatic tests use saved RailYatri replies, so they never contact RailYatri. Each pull request also
builds the page, the Docker image and these documents. Before a merge, the changed screens are tested in
a browser with live trains, on desktop and at phone width.
