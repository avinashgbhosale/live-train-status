# Change log

Newest first. Each entry is one merged pull request, with the bugs that testing found before the merge.

## A live map of the trains in a district

27 December 2026, [PR #29](https://github.com/avinashgbhosale/live-train-status/pull/29)

- Choose a state and a district to see its trains on a map and in a list, with where each one was last reported and
  how late it is. Trains that only pass through are included.
- Trains planned to be there without a report from the last hour are listed apart.
- Testing found that the map credits covered trains on a narrow phone, so they are now below the map, also on a
  train's page. Escape did not close a list opened from a marker with the keyboard.

## A warning for old timetables

27 December 2026, [PR #28](https://github.com/avinashgbhosale/live-train-status/pull/28)

- For most local trains, RailYatri still has a timetable from 2014 to 2019, and the times are often wrong. These
  trains now say so on their page, on station boards, between stations, among saved trains and in shared messages.

## Trains the search between stations leaves out

27 December 2026, [PR #27](https://github.com/avinashgbhosale/live-train-status/pull/27)

- RailYatri's search between stations leaves out some trains, many of them local. The list now adds them a few
  seconds after it opens: 5 from Lucknow to Varanasi and 30 from Delhi to Ghaziabad on 28 December.

## Boards for stations RailYatri does not list

27 December 2026, [PR #26](https://github.com/avinashgbhosale/live-train-status/pull/26)

- The board said no trains were due at Jhansi, Rani Kamlapati, Ayodhya Cantt, SMVT Bengaluru and other stations for
  which RailYatri has no train list. It now shows their trains to and from 40 large stations, and says that others
  can be missing.

## Stations near you

27 December 2026, [PR #25](https://github.com/avinashgbhosale/live-train-status/pull/25)

- **Stations near me** on the home page lists the six nearest stations, each opening its station board.
- Testing found that pressing it lost a keyboard user's place on the page, because the button was switched off
  while it worked. **Refresh** on a train's page did the same, also when the page refreshed by itself.

## When a train next runs

27 December 2026, [PR #24](https://github.com/avinashgbhosale/live-train-status/pull/24)

- A train's page always lists the days it runs, not only on a day it does not. If it does not run daily, the page
  says when it is next due to leave its first station.
- A saved train that does not run today says when it next leaves.

## No more "Platform -1"

27 December 2026, [PR #23](https://github.com/avinashgbhosale/live-train-status/pull/23)

- Some trains, such as 36818 at Howrah, showed "Platform -1" because the source sends that when it does not
  know the platform. The platform is now left out.

## One limit on requests to RailYatri

27 December 2026, [PR #22](https://github.com/avinashgbhosale/live-train-status/pull/22)

- All visitors together now make at most 24 requests to RailYatri at a time. Before, the number grew with
  every open page.
- Station boards no longer forget which day a train reaches the station when many pages are open.
  Looking it up again cost an extra request for some trains.

## Trains with Sleeper, Third AC or Second AC

27 December 2026, [PR #21](https://github.com/avinashgbhosale/live-train-status/pull/21)

- Trains between stations can be limited to those with Sleeper, Third AC or Second AC. Other classes are
  left out because the source is often wrong about them.

## Sort trains between stations

27 December 2026, [PR #20](https://github.com/avinashgbhosale/live-train-status/pull/20)

- Trains between stations can be sorted by departure, arrival or travel time.

## Your trip

27 December 2026, [PR #19](https://github.com/avinashgbhosale/live-train-status/pull/19)

- A train opened from a route shows the times at your two stations first, and marks them in the station
  list. The alert and recent delays start with the station where you get off.
- A long station name no longer runs off the side of a train's page on narrow phones.

## Risky changes

27 December 2026, [PR #18](https://github.com/avinashgbhosale/live-train-status/pull/18)

- Journeys with one change say whether the first train arrived in time on its runs from the last 4 days.
  A journey is marked **Risky** if at least one run arrived after the second train was due to leave.
- On narrow phones, a long date no longer pushes the times in a train list out of line.

## Special trains that may not run

27 December 2026, [PR #17](https://github.com/avinashgbhosale/live-train-status/pull/17)

- Trains between stations marks special trains that are listed but may not run. They are no longer used
  for journeys with one change.
- A train without live status now shows what is known: that its timetable starts later, that it has no
  timetable, or only that there is no live status. Before, the page said it "was not found or no longer
  runs" in every case.

## Journeys with one change

27 December 2026, [PR #16](https://github.com/avinashgbhosale/live-train-status/pull/16)

- When two stations have no direct train that day, a button finds journeys with one change at a large
  station. Before, the page only said there were none.

Fixed during testing:

- Searching the same route again showed the earlier journeys before the button was pressed.
- Pressing **Try again** lost your place on the page when using the keyboard.
- Pressing the button without a connection showed nothing. It now says so and searches once you are online.

## Filter the station board

27 December 2026, [PR #15](https://github.com/avinashgbhosale/live-train-status/pull/15)

- A box above the station board narrows the list by train number, name, or the station where the train
  starts or ends. At 06:50 on 27 December, Howrah's board had 69 trains.
- The filter is still there when you come back from a train.

Fixed during testing:

- The box's label was cut off on 320-pixel screens.

## Recent routes and stations

27 December 2026, [PR #14](https://github.com/avinashgbhosale/live-train-status/pull/14)

- The home page keeps your last four routes and last four stations. Before, you had to choose the stations
  again on every visit.
- With two tabs open, one tab no longer overwrites the saved or recent trains added in the other.

Fixed during testing:

- Damaged data for a saved or recent train could leave the home page blank.
- Buttons and links had no clear outline when reached with the keyboard.

## Yesterday's late trains between stations

27 December 2026, [PR #13](https://github.com/avinashgbhosale/live-train-status/pull/13)

- In the first hours of the day, trains planned late yesterday that are still to come are listed first.
- A departure expected after midnight now shows its date.

Fixed during testing:

- On a route with no trains today, the page said so before it had checked yesterday's trains, and did not
  say when that check failed.

## Very late trains on the station board

27 December 2026, [PR #12](https://github.com/avinashgbhosale/live-train-status/pull/12)

- The station board now includes trains planned up to 8 hours ago that are still to come. Before, a train
  more than an hour late was missing.

Fixed during testing:

- When late trains were added above the train being read, that train moved off the screen. This also
  affected trains between stations.
- When late trains could not be refreshed, the page did not say that the ones shown were old.

## Live times between stations

27 December 2026, [PR #11](https://github.com/avinashgbhosale/live-train-status/pull/11)

- Today's trains between two stations show live times, delay and platform.
- A late train that can still be caught is no longer hidden with the ones that have left.

Fixed during testing:

- Going back from a train hid the earlier trains again after they had been shown.
- Showing the earlier trains with the keyboard lost the place on the page.

## Share a train

27 December 2026, [PR #10](https://github.com/avinashgbhosale/live-train-status/pull/10)

- **Share** on a train's page sends its status and a link to that run, or copies them where the browser
  has no share menu.

Fixed during testing:

- Choosing **Share** again while its message was showing did not keep the message open for longer.

## Live status for saved trains

27 December 2026, [PR #9](https://github.com/avinashgbhosale/live-train-status/pull/9)

- Saved trains on the home page show where they are and how late they are.

Fixed during testing:

- Opening a saved train whose status could not be loaded asked for it again and again without stopping.

## Recent delays

27 December 2026, [PR #8](https://github.com/avinashgbhosale/live-train-status/pull/8)

- A train's page can show how late it was at a chosen station on its runs from the last 4 days.

Fixed during testing:

- Choosing another start date switched the list to the last station without saying so.
- Opening the list with the keyboard lost the place on the page.

## Install on a phone

27 December 2026, [PR #7](https://github.com/avinashgbhosale/live-train-status/pull/7)

- The site can be installed like an app, and opens without a connection.
- Arrival alerts can now show notifications on Android.

Fixed during testing:

- After an update, the next visit could still show the previous version.
- The home page did not say that there was no connection.
- A train page opened without a connection stayed on the error after the connection came back.

## Arrival alert

27 December 2026, [PR #6](https://github.com/avinashgbhosale/live-train-status/pull/6)

- Added an alert 10 to 60 minutes before the train reaches a chosen stop, with a sound, a message and a
  notification where the browser allows it.

Fixed during testing:

- After a reload the alert made no sound. The page now says that sound is off and turns it on at the
  first tap.
- With the site open in two tabs, both sounded.

## Station board

27 December 2026, [PR #5](https://github.com/avinashgbhosale/live-train-status/pull/5)

- Added a board of the trains due at a station, with delay and platform.
- Added `/api/stations/{code}/board`.

Fixed during testing:

- A train could show at a station because of a report from before it left. This also affected the train
  page.
- A station without a name in the source was blank. Its code is shown instead.

## Documentation site

27 December 2026, [PR #4](https://github.com/avinashgbhosale/live-train-status/pull/4)

- Added this site, and a check that it builds in every pull request.

## Trains between two stations

27 December 2026, [PR #3](https://github.com/avinashgbhosale/live-train-status/pull/3)

- Added a search by two stations and a date, with links to the run that serves your station.
- Added `/api/stations` and `/api/trains-between`.

Fixed during testing:

- Typing over a chosen station and searching at once used the old station.
- The clear button in train search was invisible in dark mode.

## React and Material UI

27 December 2026, [PR #2](https://github.com/avinashgbhosale/live-train-status/pull/2)

- Rebuilt the page with React, TypeScript and Material UI.
- Added a light and dark switch.
- Train addresses changed from `/?train=12951` to `/train/12951`.
- Fonts and map code are now part of the app instead of loaded from other sites.

Fixed during testing:

- Opening a train from the home page or search showed a blank page.
- The search box had no clear button.
- Unknown addresses gave a server error when the page had not been built.

## First version

27 December 2026, [PR #1](https://github.com/avinashgbhosale/live-train-status/pull/1)

- Search by number or name, live position, delay, next stop, route map and station times.
- Runs from the last four days, cancelled and diverted trains, saved and recent trains.
- Docker image and automatic tests.

Fixed during testing:

- Typing a new number right after picking a suggestion could open the previous train.
- The browser tab kept the previous train's position after a search that found nothing.
