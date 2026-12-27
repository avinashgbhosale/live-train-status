# API

The page uses these requests. A running app also has interactive documentation at `/docs`.

| Request | Returns |
| --- | --- |
| `GET /api/search?q=deccan` | Up to 20 trains matching a name or number (3 to 60 characters) |
| `GET /api/stations?q=pune` | Up to 20 stations matching a name or code (2 to 60 characters) |
| `GET /api/stations/PUNE/board` | Trains due at a station, planned from 1 hour ago to 2 hours ahead |
| `GET /api/stations/PUNE/late` | Trains planned up to 8 hours ago that are still to come |
| `GET /api/trains-between?from=PUNE&to=CSMT&date=2026-12-28` | Direct trains that day. Today if there is no date, up to 120 days ahead |
| `GET /api/trains-between/one-change?from=PUNE&to=GHY&date=2026-12-28` | Timetable journeys with one change that day. `wait` and `minutes` are in minutes, `unchecked` counts timetables that did not load |
| `GET /api/trains-between/live?from=PUNE&to=CSMT` | Live times for today's trains planned from 8 hours ago to 3 hours ahead |
| `GET /api/trains-between/unlisted?from=LKO&to=BSB&date=2026-12-28` | Direct trains that day that `/api/trains-between` leaves out. Takes up to about 10 seconds |
| `GET /api/trains/12951/status` | The run on its way now, otherwise today's run |
| `GET /api/trains/12951/status?date=2026-12-26` | The run that started on that date, up to 4 days back |
| `GET /api/trains/12951/delays` | Minutes late at each station on the runs of the last 4 days |

Times carry the Indian offset, for example `2026-12-28T07:15+05:30`.

A train's status has `next_run`, when the timetable next has it leave its first station. It is `null` when that is
more than a week away or not known.

Trains have `old_timetable`, the year their timetable started if that is more than 5 years ago, otherwise `null`. Planned
times and delays are then often wrong. It is always `null` in `/api/trains-between` and `one-change`, because the
search does not say.

| Status | Meaning |
| --- | --- |
| 404 | No such station, or a train without live status. `detail` says what is known |
| 422 | A value is missing or out of range |
| 502 | RailYatri did not answer or its reply could not be read |

## Trains the search leaves out

`/api/trains-between/unlisted` gives trains as in `/api/trains-between`, except that `classes` is `null`, because it
is not known. Trains due around now have live times under `live`. For the others it is `null`.

- `unchecked` counts trains that may belong in the list but did not load. `without_live` counts trains in the list
  whose live times did not load.
- `complete` is `false` if RailYatri has no train list for one of the stations. No trains can then be found.

## Recent delays

```json
{
  "runs": [{"start_date": "2026-12-25", "state": "arrived", "delays": {"BVI": 15, "NDLS": 109}}],
  "unchecked": 0
}
```

- A station missing from `delays` has no report, or the train has not reached it.
- `unchecked` is the number of runs that did not load.

## Station board

Each train has planned and expected times, `delay` in minutes, `platform`, and one of these states:

| `state` | Meaning |
| --- | --- |
| `at` | At the station now |
| `expected` | On its way, with a live delay |
| `planned` | No live report in the last three hours, so only planned times |
| `cancelled` | This run is cancelled |
| `diverted` | The train is taking a route that misses this station |

`unchecked` is the number of trains left out because their live status did not load.

`complete` is `false` if RailYatri has no page for the station. The trains then come from timetables to and from 40
large stations, and some can be missing.

## Trains between stations

```json
{
  "number": "22193",
  "name": "Daund - Gwalior SF Express",
  "from": {"code": "PUNE", "name": "Pune Jn"},
  "to": {"code": "PNVL", "name": "Panvel"},
  "departs": "2026-12-28T00:25+05:30",
  "arrives": "2026-12-28T02:45+05:30",
  "minutes": 140,
  "km": 120,
  "run_days": ["MON"],
  "classes": ["SL", "3A", "2A"],
  "start_date": "2026-12-27",
  "unconfirmed": false
}
```

- `classes` covers Sleeper, Third AC and Second AC only. A train may have other classes too.
- `unconfirmed` marks a special train that is listed but may not run.
- `from` and `to` are the stations the train really uses, which can be near the ones asked for.
- `start_date` is the day the run left its first station. Use it as `date` in the status request. It
  is `null` when RailYatri does not say which day of the journey this is.

### Live times

```json
{
  "date": "2026-12-27",
  "trains": {
    "22158": {
      "state": "expected",
      "delay": 408,
      "expected_departure": "2026-12-27T08:38+05:30",
      "expected_arrival": "2026-12-27T11:49+05:30",
      "platform": 2
    }
  },
  "yesterday": [],
  "unchecked": 0
}
```

- `trains` is keyed by train number. `state` is one of the station board's states, or `left`.
- `diverted` also covers a train that misses the station where you get off.
- `yesterday` lists trains planned yesterday, within the last 8 hours, that are still to come. Each is a
  train as in `/api/trains-between`, with these times under `live`. It is `null` if they could not be
  checked.
- `unchecked` is the number of trains whose live status did not load.
