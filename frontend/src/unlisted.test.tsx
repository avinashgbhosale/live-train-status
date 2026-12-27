import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Journey, LiveTimes, UnlistedTrains } from "./api";
import { mockApi, renderApp } from "./testing";

const LKO = { code: "LKO", name: "Lucknow" };
const BSB = { code: "BSB", name: "Varanasi Jn" };
const PLACES = { from: LKO, to: BSB };

const makeTrain = (number: string, clock: string): Journey => ({
  number,
  name: "Express",
  ...PLACES,
  departs: `2026-12-27T${clock}+05:30`,
  arrives: "2026-12-27T23:50+05:30",
  minutes: 300,
  km: 301,
  run_days: ["SUN"],
  classes: [],
  start_date: "2026-12-27",
  unconfirmed: false,
  old_timetable: null,
});
const LATE: LiveTimes = {
  state: "expected",
  delay: 25,
  expected_departure: "2026-12-27T16:45+05:30",
  expected_arrival: "2026-12-28T00:15+05:30",
  platform: 4,
};

function show(unlisted: Partial<UnlistedTrains> | null, listed = [makeTrain("12238", "15:00"), makeTrain("13006", "18:00")]) {
  const reply = { date: "2026-12-27", trains: [], unchecked: 0, without_live: 0, complete: true, ...unlisted };
  mockApi({
    "/api/trains-between/live": { date: "2026-12-27", trains: {}, yesterday: [], unchecked: 0 },
    ...(unlisted && { "/api/trains-between/unlisted": reply }),
    "/api/trains-between?": { ...PLACES, date: "2026-12-27", trains: listed },
  });
  renderApp("/between/LKO/BSB");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T14:00:00+05:30") });
  vi.stubGlobal("scrollTo", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("trains the search leaves out join the list in order, with live times", async () => {
  show({ trains: [{ ...makeTrain("14226", "16:20"), live: LATE }, { ...makeTrain("13006", "18:00"), live: null }] });
  const added = await screen.findByRole("link", { name: /14226/ });
  expect(added).toHaveTextContent("16:45");
  expect(added).toHaveTextContent("25 min late");
  const numbers = screen.getAllByRole("link", { name: /Express/ }).map((link) => link.textContent?.slice(0, 5));
  expect(numbers).toEqual(["12238", "14226", "13006"]);
});

test.each([
  [null, /the check for them failed/],
  [{ complete: false }, /RailYatri has no train list for one of these stations/],
  [{ unchecked: 3 }, /because 3 could not be checked/],
  [{ without_live: 2 }, /Live times could not be loaded for 2 of these trains/],
])("says what could not be checked: %j", async (unlisted, message) => {
  show(unlisted);
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.getByRole("link", { name: /12238/ })).toBeVisible();
});

test("does not say there are no direct trains when the search left one out", async () => {
  show({ trains: [{ ...makeTrain("14226", "16:20"), live: null }] }, []);
  expect(await screen.findByRole("link", { name: /14226/ })).toBeVisible();
  expect(screen.queryByText(/No direct trains/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Find journeys with one change" })).toBeNull();
});

test("says that trains whose classes are not known are left out of a class", async () => {
  show({ trains: [{ ...makeTrain("14226", "16:20"), classes: null, live: null }] });
  await screen.findByRole("link", { name: /14226/ });
  await userEvent.click(screen.getByRole("combobox", { name: "Class" }));
  await userEvent.click(screen.getByRole("option", { name: "Sleeper (SL)" }));
  expect(await screen.findByText(/1 more not shown, because their classes are not known/)).toBeVisible();
  expect(screen.queryByRole("link", { name: /14226/ })).toBeNull();
});
