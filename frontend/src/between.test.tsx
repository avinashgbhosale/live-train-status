import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Journey, LiveBetween, LiveTimes } from "./api";
import { addDays, istNow, runDays } from "./format";
import { makeStatus, mockApi, renderApp } from "./testing";

const PUNE = { code: "PUNE", name: "Pune Jn" };
const CSMT = { code: "CSMT", name: "Mumbai CSMT" };

const makeJourney = (changes: Partial<Journey>): Journey => ({
  number: "12124",
  name: "Deccan Queen",
  from: PUNE,
  to: CSMT,
  departs: "2026-12-27T07:15+05:30",
  arrives: "2026-12-27T10:25+05:30",
  minutes: 190,
  km: 192,
  run_days: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
  classes: [],
  start_date: "2026-12-27",
  unconfirmed: false,
  old_timetable: null,
  ...changes,
});

const TRAINS = [
  makeJourney({}),
  makeJourney({
    number: "18519",
    name: "Late Night Express",
    departs: "2026-12-27T23:40+05:30",
    arrives: "2026-12-28T02:40+05:30",
    run_days: ["SUN"],
    start_date: "2026-12-25",
  }),
];

const address = () => screen.getByTestId("address").textContent;

async function choose(label: string, text: string, option: RegExp) {
  const field = screen.getByRole("combobox", { name: label });
  await userEvent.clear(field);
  await userEvent.type(field, text);
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn(async () => {}));
  // Noon in India.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T06:30:00Z") });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("finds trains for the chosen stations, after swapping them", async () => {
  const api = mockApi({ "/api/stations": [PUNE, CSMT], "/api/trains-between": { from: CSMT, to: PUNE, date: "2026-12-27", trains: TRAINS } });
  renderApp();
  await choose("From", "pune", /Pune Jn/);
  await choose("To", "mumbai", /Mumbai CSMT/);
  await userEvent.click(screen.getByRole("button", { name: "Swap stations" }));
  expect(screen.getByRole("combobox", { name: "From" })).toHaveValue("Mumbai CSMT (CSMT)");
  await userEvent.click(screen.getByRole("button", { name: "Find trains" }));
  expect(address()).toBe("/between/CSMT/PUNE?date=2026-12-27");
  expect(await screen.findByRole("heading", { name: "Mumbai CSMT to Pune Jn" })).toBeVisible();
  expect(api).toHaveBeenCalledWith("/api/trains-between?from=CSMT&to=PUNE&date=2026-12-27", expect.anything());
});

test("asks for stations picked from the list", async () => {
  mockApi({ "/api/stations": [PUNE] });
  renderApp();
  await userEvent.click(screen.getByRole("button", { name: "Find trains" }));
  expect(screen.getAllByText("Choose a station from the list.")).toHaveLength(2);
  await choose("From", "pune", /Pune Jn/);
  await choose("To", "pune", /Pune Jn/);
  expect(screen.getByText("Choose a different station.")).toBeVisible();
  expect(address()).toBe("/");
});

test.each([
  ["Enter", () => userEvent.keyboard("{Enter}")],
  ["Find trains", () => userEvent.click(screen.getByRole("button", { name: "Find trains" }))],
])("typing over a chosen station drops it before %s", async (_, submit) => {
  mockApi({ "/api/stations?q=ndls": [], "/api/stations": [PUNE, CSMT] });
  renderApp();
  await choose("From", "pune", /Pune Jn/);
  await choose("To", "mumbai", /Mumbai CSMT/);
  const to = screen.getByRole("combobox", { name: "To" });
  await userEvent.tripleClick(to);
  await userEvent.keyboard("ndls");
  await submit();
  expect(address()).toBe("/");
  expect(screen.getByText("Choose a station from the list.")).toBeVisible();
  expect(to).toHaveValue("ndls");
  await userEvent.click(within(screen.getByRole("form", { name: "Trains between stations" })).getByRole("button", { name: "Clear To" }));
  expect(to).toHaveValue("");
});

test("lists later trains first and opens the run that will reach the station", async () => {
  mockApi({ "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-27", trains: TRAINS }, "/api/trains/": makeStatus() });
  renderApp("/between/PUNE/CSMT");
  expect(await screen.findByText("Mon, 28 Dec")).toBeVisible();
  expect(screen.queryByText(/Deccan Queen/)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Show 1 due to leave earlier today" }));
  expect(screen.getByText(/Deccan Queen/)).toBeVisible();
  expect(screen.getByRole("list", { name: "Trains" })).toHaveFocus();
  await userEvent.click(screen.getByRole("link", { name: /18519/ }));
  expect(address()).toBe("/train/18519?date=2026-12-25&from=PUNE&to=CSMT");
  await userEvent.click(screen.getByRole("button", { name: "Browser back" }));
  expect(await screen.findByText(/Deccan Queen/)).toBeVisible();
});

test("a run that has not started opens the train without a date", async () => {
  const trains = [makeJourney({ departs: "2026-12-30T07:15+05:30", arrives: "2026-12-30T10:25+05:30", start_date: "2026-12-30" })];
  mockApi({ "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-30", trains } });
  renderApp("/between/PUNE/CSMT?date=2026-12-30");
  expect(await screen.findByRole("link", { name: /12124/ })).toHaveAttribute("href", "/train/12124");
});

const makeLive = (changes: Partial<LiveTimes> = {}): LiveTimes => ({
  state: "expected",
  delay: 408,
  expected_departure: "2026-12-27T14:03+05:30",
  expected_arrival: "2026-12-27T17:13+05:30",
  platform: 5,
  ...changes,
});

const YESTERDAY = {
  ...makeJourney({ departs: "2026-12-26T23:05+05:30", arrives: "2026-12-27T02:15+05:30", start_date: "2026-12-25" }),
  live: makeLive({ delay: 590, expected_departure: "2026-12-27T08:55+05:30", expected_arrival: "2026-12-27T12:05+05:30" }),
};

function showLive(live: Record<string, LiveTimes>, unchecked = 0, yesterday: LiveBetween["yesterday"] = [], trains = TRAINS) {
  const api = mockApi({
    "/api/trains-between/live": { date: "2026-12-27", trains: live, yesterday, unchecked },
    "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-27", trains },
  });
  renderApp("/between/PUNE/CSMT");
  return api;
}

test("a late train that can still be caught is not hidden", async () => {
  showLive({ "12124": makeLive() });
  const late = await screen.findByRole("link", { name: /12124/ });
  expect(late).toHaveTextContent("14:03");
  expect(late).toHaveTextContent("17:13");
  expect(late).toHaveTextContent("6 h 48 min late");
  expect(late).toHaveTextContent("Platform 5");
  expect(screen.queryByRole("button", { name: /due to leave earlier/ })).toBeNull();
});

test.each([
  [{ state: "left" }, "Already left"],
  [{ state: "cancelled" }, "Cancelled"],
  [{ state: "planned" }, "No live report"],
] as const)("an earlier train stays hidden when %o", async (changes, text) => {
  showLive({ "12124": makeLive({ delay: null, expected_departure: null, expected_arrival: null, ...changes }) }, 2);
  expect(await screen.findByText(/2 could not be checked/)).toBeVisible();
  expect(screen.queryByRole("link", { name: /12124/ })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Show 1 due to leave earlier today" }));
  expect(screen.getByRole("link", { name: /12124/ })).toHaveTextContent(text);
});

test("an expected time in the past is not called on time", async () => {
  showLive({ "12124": makeLive({ delay: 0, expected_departure: "2026-12-27T07:15+05:30" }) });
  expect(await screen.findByText("Was due, not reported as left")).toBeVisible();
});

test("shows the timetable when live times do not load", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) =>
    url.includes("/live")
      ? new Response(JSON.stringify({ detail: "No answer" }), { status: 502 })
      : new Response(JSON.stringify({ from: PUNE, to: CSMT, date: "2026-12-27", trains: TRAINS })),
  ));
  renderApp("/between/PUNE/CSMT");
  expect(await screen.findByText(/Live times could not be loaded/)).toBeVisible();
  expect(screen.getByRole("link", { name: /18519/ })).toBeVisible();
});

test("yesterday's late train comes first and opens its own run", async () => {
  showLive({}, 0, [YESTERDAY]);
  const train = await screen.findByRole("link", { name: /Yesterday's train, planned for Sat, 26 Dec/ });
  expect(screen.getAllByRole("listitem")[0]).toContainElement(train);
  expect(train).toHaveTextContent("08:5523:05");
  expect(train).not.toHaveTextContent("27 Dec");
  expect(train).toHaveAttribute("href", `/train/${YESTERDAY.number}?date=2026-12-25&from=PUNE&to=CSMT`);
});

test("yesterday's late train is listed when none run today", async () => {
  showLive({}, 0, [YESTERDAY], []);
  expect(await screen.findByText(/Yesterday's train/)).toBeVisible();
  expect(screen.queryByText(/No direct trains/)).toBeNull();
});

test("does not say there are no trains until yesterday's have been checked", async () => {
  const api = mockApi({});
  api.mockImplementation((url: string) =>
    url.startsWith("/api/trains-between/live")
      ? new Promise(() => {})
      : Promise.resolve(new Response(JSON.stringify({ from: PUNE, to: CSMT, date: "2026-12-27", trains: [] }))),
  );
  renderApp("/between/PUNE/CSMT");
  expect(await screen.findByText("Checking live times…")).toBeVisible();
  expect(screen.queryByText(/No direct trains/)).toBeNull();
});

test("says when yesterday's trains could not be checked and none run today", async () => {
  showLive({}, 0, null, []);
  expect(await screen.findByText(/No direct trains/)).toBeVisible();
  expect(screen.getByText("Late trains from yesterday could not be checked.")).toBeVisible();
});

test("says when yesterday's trains could not be checked", async () => {
  showLive({}, 0, null);
  expect(await screen.findByText(/Late trains from yesterday could not be checked/)).toBeVisible();
});

test("a departure expected after midnight shows its date", async () => {
  showLive({ "12124": makeLive({ expected_departure: "2026-12-28T00:20+05:30" }) });
  expect(await screen.findByRole("link", { name: /12124/ })).toHaveTextContent("Mon, 28 Dec");
});

test("another day has no live times", async () => {
  const trains = [makeJourney({ departs: "2026-12-30T07:15+05:30", start_date: "2026-12-30" })];
  const api = mockApi({ "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-30", trains } });
  renderApp("/between/PUNE/CSMT?date=2026-12-30");
  expect(await screen.findByText(/Timetable times/)).toBeVisible();
  expect(api.mock.calls.filter(([url]) => url.includes("/live"))).toEqual([]);
});

test("says when there are no direct trains", async () => {
  mockApi({ "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-27", trains: [] } });
  renderApp("/between/PUNE/CSMT");
  expect(await screen.findByText(/No direct trains on this day/)).toBeVisible();
});

test("marks a train that may not run and still offers a change", async () => {
  const later = { departs: "2026-12-30T07:15+05:30", start_date: "2026-12-30" };
  const special = makeJourney({ ...later, number: "06221", name: "Mys Special", start_date: null, unconfirmed: true });
  const show = (trains: Journey[]) => {
    cleanup();
    mockApi({ "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-30", trains } });
    renderApp("/between/PUNE/CSMT?date=2026-12-30");
  };
  show([special]);
  expect(await screen.findByRole("link", { name: /06221.*may not run/ })).toBeVisible();
  expect(await screen.findByRole("button", { name: "Find journeys with one change" })).toBeVisible();
  show([special, makeJourney(later)]);
  expect(await screen.findByRole("link", { name: /12124/ })).not.toHaveTextContent("may not run");
  expect(screen.queryByRole("button", { name: "Find journeys with one change" })).toBeNull();
});

test("dates follow India, not the viewer's clock", () => {
  expect(istNow(Date.parse("2026-12-31T19:00:00Z"))).toBe("2027-01-01T00:30");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(runDays(["MON", "SUN"])).toBe("Mon, Sun");
});
