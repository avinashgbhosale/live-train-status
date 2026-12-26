# Research

What was tried, what worked and what the replies look like. Checked on 27 December 2026.

None of these RailYatri addresses is a documented or guaranteed interface. They can change without
notice.

## Live status

| Source | Result |
| --- | --- |
| [NTES](https://enquiry.indianrail.gov.in/mntes/), the Indian Railways enquiry site | Timed out from the development server |
| RailYatri live status pages | Work. **Used** |

`https://www.railyatri.in/live-train-status/12951?start_day=0` is a web page with its data in a
`__NEXT_DATA__` script tag. `start_day` is how many days ago the run started.

- It sends no permission for other sites to read it from a browser (CORS), so the app needs a server.
  The three search addresses below do allow it.
- It has the delay, last report, stations passed and ahead, platforms and station coordinates.
- Actual times are clock times without a date.
- A diversion is reported as its two end stations. The stations between them were not served.
- Some stations have no report even after the train has passed.
- Reports can contradict each other. Train 18519 was once shown past Karjat at 03:15 with the next
  stop, Kalyan, expected at 03:10.

## Train search

`https://search.railyatri.in/v2/mobile/trainsearch.json?q=deccan` accepts names and numbers. Guessed
addresses returned web pages or nothing; this one was found in the scripts of RailYatri's own site.

## Station search

`https://api.railyatri.in/api/common_city_station_search.json?hide_city=true&q=pune` accepts names and
codes. Short text matches widely: `pu` returned 20 stations. The app therefore looks for an exact
code when it checks a station.

## Trains between stations

`https://trainticketapi.railyatri.in/api/trains-between-station-with-sa.json?from=PUNE&to=CSMT&dateOfJourney=28-12-2026`

- **Mostly seat availability**, more than 90% of the reply. The app keeps only the timetable fields.
- **Nearby stations are included.** Pune to Mumbai CSMT also returns trains to Panvel, Lokmanya Tilak
  Terminus, Dadar and Kalyan.
- **The day of the journey can be missing.** `from_day` and `to_day` were absent in 5 of 166 rows
  sampled. In the others, the duration matched the two times.
- **No trains** is a normal reply with an empty list.

## Station board

Not solved yet. RailYatri's `/arrival-departure` page has a form for a station and a number of hours,
but no data was found in the page itself.
