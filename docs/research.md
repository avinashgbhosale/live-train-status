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
- A run can carry a report from before it left. Train 51402, due out at 21:15, had one from 12:18 the
  same day. The app ignores such reports.
- The platform is `0` or `-1` when it is not known. The app then uses the timetable's platform, or shows none.
- It gives the days a train runs, which are reliable: for all 107 trains compared on 27 December 2026, on ten
  routes, they were the same as on erail.in. 85 of those trains do not run daily. The app gives the next run from
  these days.
- The start time in the live status can differ from the timetable. Of 30 trains checked, one did: 22144 had 19:50
  instead of 19:40. The app uses the timetable for the next run.
- Reports can contradict each other. Train 18519 was once shown past Karjat at 03:15 with the next
  stop, Kalyan, expected at 03:10.

**Earlier runs.** Checked for 8 trains on the 4 days before:

- Finished runs have a delay for every station reached. Stations ahead also carry one, often 0, so the
  app does not count them.
- RailYatri has its own field for past delays, but it was empty for 12951.
- Train 51402 had no reports on any of the 4 days.
- Train 12002 was "not found" on two of the days, although it runs.
- The travel classes here are not used, because passenger train 51402 was listed with First AC.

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
- **It has no live times.** At 06:08 on 27 December, two of the 15 Pune to Mumbai trains planned in the
  6 hours before had not reached Pune yet: 22158, 6 h 48 min late, and 07087, 5 h 10 min late. The app
  adds live times from each train's status.
- **It holds one day, so late trains drop out at midnight.** On the night of 26 December, 22 trains
  planned before midnight on 11 routes left after it, up to 8 h 13 min late. The timetable of the day
  before still loads, so the app adds them from there.

### Special trains that may not run

On 27 December, 42 of the 725 trains listed on 23 routes for the next days had `train_from` set to `tmp`
and no `from_day`. 39 of them had no timetable, and RailYatri's live page called them expired. The app
marks all 42, because a few special trains do run.

Another 9 trains with a timetable had no live status. Some start later, such as 04110 on 28 December.
Others, such as 02564, are listed as daily. The app used to say that these no longer run.

For numbers that do not exist, such as 88888, RailYatri gives a made-up name like `Test`.

### Journeys with one change

The timetable has direct trains only. On 27 December, 9 of the 12 long routes tried had none for the
next day. Joining the timetables to and from 40 large stations gave journeys on 7 of those 9. The two
without were Shimla to New Delhi and Jaisalmer to Chennai.

- A search took 2 to 6 seconds and 39 to 101 requests, so the app searches only when asked.
- On six of the routes, all 96 stops that could be checked were on the trains' own pages. Two special
  trains, 06221 and 06137, had no page.

A live check would add little here. Of 17 journeys found for 27 December, 3 had a live report for the
first train, and none of those was late. The first train's recent runs say more. Of 40 journeys on ten
routes for 28 December, 23 had runs to compare. In 4 of them, the first train had arrived at least once
after the second was due to leave, and in 2 of them every time: 22158 and 11058, both at Kalyan.

## Travel classes

RailYatri lists classes for every train between two stations, but they are not always right. The classes
of 186 trains on six routes were compared with the coach lists on erail.in on 27 December:

| Class | Trains where the two differ |
| --- | --- |
| Sleeper (SL) | 2 |
| Second AC (2A) | 2 |
| Third AC (3A) | 3 |
| First AC (1A) | 8 |
| Second Sitting (2S) | 10 |
| AC Chair Car (CC) | 13 |
| Third AC Economy (3E) | 13 |

In all, 46 trains differ in at least one class. The app therefore offers only Sleeper, Third AC and Second
AC, and does not list classes on each train. Some differences may be erail.in's mistakes.

## Order of trains between stations

An early train is often overtaken. Of 64 trains from New Delhi to Kanpur on 28 December, 25 left no later
than another train that arrived no later. The fastest train from Kanpur to Prayagraj was 31st of 59 in
order of departure. This is why the list can be sorted by arrival and travel time.

**The search leaves out trains.** On 24 routes on 27 December, erail.in listed 224 daily trains. The search left out
37 of them. 13 of those, on 6 routes, run daily between the two stations according to their own RailYatri page. Most of the rest have
no such page.

**The train lists of the two stations fill the gap.** A train on both lists that the search does not give is looked up
on its own page, which has its route and running days. On 17 routes for 28 December, the search gave 604 trains and
this added 67, on 8 of the routes. It found 12 of the 13 above. The other, 14225 from Ayodhya Cantt, cannot be
found, because that station has no list.

## Station board

| Source | Result |
| --- | --- |
| The form on RailYatri's `/arrival-departure` page | Redirects to the home page without results |
| RailYatri station pages, such as `/stations/new-delhi-ndls` | Work. **Used** |

A station page lists every train that calls there, 348 at Pune and 394 at New Delhi, but has no live
data. The app adds that from each train's live status.

- Only the code at the end of the address matters: `/stations/x-ndls` works too.
- Days are single letters, so T is Tuesday or Thursday, and they are often missing. They matched the
  timetable for 33 of 34 trains; train 20953 showed the day it left its first station instead. They are
  used only to skip trains that cannot be due.
- **Some stations have no page.** RailYatri redirects to its page for trains between stations. This was so for 7 of
  195 stops sampled from 26 trains on 27 December. Some are busy stations that are new or renamed: Jhansi (VGLJ),
  Rani Kamlapati (RKMP), Ayodhya Cantt (AYC), SMVT Bengaluru (SMVB). The old code's page is no use: at Jhansi, none of its 15 trains were among the
  38 that erail.in listed.
- **Timetables to and from large stations fill most of the gap.** For nine such stations, they gave 30 of the 38
  trains that erail.in had due in the next two hours. Four of the eight missed were local
  trains. The others were not, such as 14225 at Ayodhya Cantt, which is in neither of the timetables it should be in.
- A three-hour window held 12 to 52 trains at Daund, Pune and New Delhi.
- That window misses very late trains. Around 06:20 on 27 December, 18 trains planned more than an hour
  before were still to come at Pune, New Delhi, Kanpur and Howrah, up to 7 h 42 min late.

RailYatri also has a live address without the web page around it,
`https://livestatus.railyatri.in/api/v3/train_eta_data/12951/0.json?start_day=0`. It is not used, because
it has no full timetable.

## Age of the timetables

Checked on 27 December 2026 against erail.in, at 14 stations. The table counts how far apart the planned times are.

| Trains | Compared | Up to 10 min | 11 to 30 min | More than 30 min |
| --- | --- | --- | --- | --- |
| Express | 81 | 80 | 1 | 0 |
| Local, timetable from before 2020 | 103 | 44 | 19 | 40 |

- RailYatri gives the day each timetable started as `valid_from`. 72 of the 81 express trains had one from 2026. Of
  104 local trains, only one had a timetable from after 2019.
- It is not certain that erail.in is right for each local train, but its times for express trains matched.
- The station list and the train's own page use the same old timetable, so comparing them does not show the error.
- The search between stations does not give the date. It lists few local trains.
- **Station lists are otherwise complete.** At 21 stations, erail.in had 1,571 trains due. 111 were not in RailYatri's
  list, but none of those has a RailYatri page that shows it calling there.

## Station locations

Checked on 27 December 2026 against the coordinates in the timetables of 26 trains.

- **Wikidata** has 9,576 station codes with a location. It covers 577 of the 585 stations where those trains stop.
  95% of locations are within 0.13 km and 99% within 2.3 km. A few are far off: Khudiram Bose Pusa by 82 km.
- **DataMeet's** list, also free to use, is from 2016. It misses codes changed since, such as CSMT and PRYJ.

## Trains in a district

Checked on 27 December 2026 at about 10:00.

- For Kota, Nagpur, Vidisha and Varanasi, trains from large stations around the district were looked up too. None of
  those inside the boundary was missing from the district's own station lists. The lists also have trains that pass
  without stopping: 68 of 105 looked up in Vidisha.
- First load with the final rules: Howrah 33 seconds, Thane 58, Mumbai Suburban 58.
- Of the 9,459 stations on the app's list, 9,458 fall inside a district boundary.
