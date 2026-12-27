# Decisions

Newest first.

## Build the district map from the station lists

27 December 2026, [PR #29](https://github.com/avinashgbhosale/live-train-status/pull/29)

RailYatri has no public list of where all trains are. The app takes the lists of trains at each station in the
district, looks up those due around now and keeps the ones reported inside its boundary. This needs 80 to 340
lookups for most districts and 660 for Thane, so the reply is kept for 3 minutes. A whole state would need
thousands, so it is not offered.

- **Only reports from the last hour are on the map.** Older ones stay with RailYatri for hours, and the train has
  usually moved on.
- **Suburban trains are looked up for a shorter time**, 3 hours back instead of 8. Without this, Thane took 94
  seconds instead of 58.
- **A train whose next stop was expected over an hour ago is not on the map.** Some Mumbai locals always have a new
  report that they just left their first station.

Boundaries are from [geoBoundaries](https://www.geoboundaries.org), made by Pathways Data and dated 2021.
`scripts/districts.py` turns them into `app/districts.json`, which is under the same licence as its source, the Open
Database License 1.0. It simplifies the outlines by up to about 400 m, uses current names, such as Prayagraj for
Allahabad, and leaves out the 137 districts without a station. RailRadar has a paid API, but it lists no request for
all trains in an area.

## Warn about old timetables instead of hiding the trains

27 December 2026, [PR #28](https://github.com/avinashgbhosale/live-train-status/pull/28)

A timetable that started more than 5 years ago is marked as old. Hiding these trains would remove most local trains,
although many of their times are still right. The date is a better sign than the train's number, because the few
local trains with a recent timetable need no warning. The delay is measured from the same timetable, so the warning
covers it too.

## Look for trains the search leaves out after showing the list

27 December 2026, [PR #27](https://github.com/avinashgbhosale/live-train-status/pull/27)

RailYatri's search between stations leaves out some trains. The app finds them in the train lists of the two
stations, but has to open the page of every train that may fit, over 100 on some routes. That takes up to about
10 seconds, so the list opens first and these trains join it. How a train goes between two stations is kept for a
day, so a second look is quick. Late trains from yesterday are not looked for in this way.

## Build a board from timetables where there is no train list

27 December 2026, [PR #26](https://github.com/avinashgbhosale/live-train-status/pull/26)

RailYatri has no page for some busy stations, such as Jhansi, and the board said no trains were due there. It now
looks up trains between that station and the 40 large stations also used for journeys with one change. It misses
some trains, half of them local, so the board says so. The first look takes about 10 seconds and 120 requests, within the shared limit.

erail.in lists every train at these stations, but using it would add a second source that can fail or disagree.

## Find nearby stations in the browser

27 December 2026, [PR #25](https://github.com/avinashgbhosale/live-train-status/pull/25)

RailYatri's station search has no locations. The app carries its own list of about 9,500 stations from
Wikidata, which is free to use (CC0), and searches it in the browser, so nobody's location is sent to the server.
The cost is a download of about 150 KB, made only when the button is pressed. `scripts/stations.py` makes the list
again. It leaves out signal cabins and yards, and corrects four codes that have changed.

## Share one limit between all visitors

27 December 2026, [PR #22](https://github.com/avinashgbhosale/live-train-status/pull/22)

Each page looked up eight trains at a time, so ten people opening ten boards made 80 requests to RailYatri
at once, and more people made more. One limit for everybody stops that growth. The cost is that boards
slow down when many different ones open together: in a test with a stand-in for RailYatri answering in 0.3
seconds, ten boards and their late trains took 35 seconds to load for the first time.

A first version made a single train wait up to 28 seconds behind those boards. Eight connections are
now kept free of them, and the wait is the same as when nobody else is there.

## Load very late trains after the board

27 December 2026, [PR #12](https://github.com/avinashgbhosale/live-train-status/pull/12)

Checking trains planned up to eight hours ago takes much longer than the board itself. One request for
both would have raised the wait from 5 to 9 seconds to 12 to 22 seconds. The board loads first instead,
and late trains are added when they are ready. They are checked again every five minutes, not two, to
keep the number of requests down.

## Install as a web app, not a store app

27 December 2026, [PR #7](https://github.com/avinashgbhosale/live-train-status/pull/7)

A web app installs from the browser on Android, iPhone and computers with the code that already exists. A
store app would need a separate build, developer accounts and reviews. The cost is that a web app cannot
wake a locked phone on its own, which an alert would need.

## Run arrival alerts in the browser

27 December 2026, [PR #6](https://github.com/avinashgbhosale/live-train-status/pull/6)

An alert that works with the site closed needs push messages, which means storing each person's alert
and browser address on a server that is always running. The app has no accounts and no database, so the
alert runs in the open page instead. The cost is that a locked phone can stop it, which the page says.

## Build the station board from single trains

27 December 2026, [PR #5](https://github.com/avinashgbhosale/live-train-status/pull/5)

No working source for a whole board was found, so each train is checked on its own. To keep the number
of requests down, the board covers three hours, is shared between viewers for two minutes and checks
eight trains at a time. The cost was that very late trains were missing, until they got
[their own request](#load-very-late-trains-after-the-board).

## Keep trains that use a nearby station

27 December 2026, [PR #3](https://github.com/avinashgbhosale/live-train-status/pull/3)

RailYatri includes them, and for a city with several stations they are often useful. Each result
shows the station the train really uses. Hiding them would leave out real options.

## Do not guess the run when the day is missing

27 December 2026, [PR #3](https://github.com/avinashgbhosale/live-train-status/pull/3)

A few timetable rows do not say which day of the journey a station falls on. Those results open the
train's current run. A guess could show the wrong day's train without any sign of it.

## React and Material UI for the page

27 December 2026, [PR #2](https://github.com/avinashgbhosale/live-train-status/pull/2)

The first version was plain HTML and JavaScript. Avinash asked for React with Material UI before
phone support. It gives later features shared components, page addresses and data loading. The cost is a
Node.js build step, which the Docker image runs itself.

## Look for a change at 40 large stations only

27 December 2026, [PR #16](https://github.com/avinashgbhosale/live-train-status/pull/16)

Checking every station on the way would take hundreds of requests for one search. A fixed list keeps it
to about 100 at most, eight at a time, but misses journeys that change somewhere smaller. The page says
that only large stations are checked. When two trains meet at several of them, the app suggests the one
with the longest wait, because a late first train is then less likely to miss the second.

## Offer only suggestions for the exact text typed

27 December 2026, [PR #1](https://github.com/avinashgbhosale/live-train-status/pull/1) and
[PR #3](https://github.com/avinashgbhosale/live-train-status/pull/3)

Testing twice found that fast typing could open the previous train or station. Suggestions for
earlier text are never offered, and editing a chosen station drops the choice at once.

## Read RailYatri through a server

27 December 2026, [PR #1](https://github.com/avinashgbhosale/live-train-status/pull/1)

Indian Railways has no open public API for running status, and its enquiry site did not respond.
RailYatri's pages had the needed data. A server in between caches replies, and keeps the
RailYatri-specific code in one place in case the source has to change.

## Estimate the position on the map

27 December 2026, [PR #1](https://github.com/avinashgbhosale/live-train-status/pull/1)

There is no GPS position in the data. The app places the train between two stations by distance
travelled, and falls back to the last station when it cannot.
