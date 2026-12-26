# API

The page uses these requests. A running app also has interactive documentation at `/docs`.

| Request | Returns |
| --- | --- |
| `GET /api/search?q=deccan` | Up to 20 trains matching a name or number (3 to 60 characters) |
| `GET /api/stations?q=pune` | Up to 20 stations matching a name or code (2 to 60 characters) |
| `GET /api/trains-between?from=PUNE&to=CSMT&date=2026-12-28` | Direct trains that day. Today if there is no date, up to 120 days ahead |
| `GET /api/trains/12951/status` | The run on its way now, otherwise today's run |
| `GET /api/trains/12951/status?date=2026-12-26` | The run that started on that date, up to 4 days back |

Times carry the Indian offset, for example `2026-12-28T07:15+05:30`.

| Status | Meaning |
| --- | --- |
| 404 | No such train or station |
| 422 | A value is missing or out of range |
| 502 | RailYatri did not answer or its reply could not be read |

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
  "start_date": "2026-12-27"
}
```

- `from` and `to` are the stations the train really uses, which can be near the ones asked for.
- `start_date` is the day the run left its first station. Use it as `date` in the status request. It
  is `null` when RailYatri does not say which day of the journey this is.
