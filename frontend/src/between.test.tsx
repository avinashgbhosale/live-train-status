import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Journey } from "./api";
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
  start_date: "2026-12-27",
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
  expect(api.mock.lastCall?.[0]).toBe("/api/trains-between?from=CSMT&to=PUNE&date=2026-12-27");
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
  await userEvent.click(screen.getByRole("link", { name: /18519/ }));
  expect(address()).toBe("/train/18519?date=2026-12-25");
});

test("a run that has not started opens the train without a date", async () => {
  const trains = [makeJourney({ departs: "2026-12-30T07:15+05:30", arrives: "2026-12-30T10:25+05:30", start_date: "2026-12-30" })];
  mockApi({ "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-30", trains } });
  renderApp("/between/PUNE/CSMT?date=2026-12-30");
  expect(await screen.findByRole("link", { name: /12124/ })).toHaveAttribute("href", "/train/12124");
});

test("says when there are no direct trains", async () => {
  mockApi({ "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-27", trains: [] } });
  renderApp("/between/PUNE/CSMT");
  expect(await screen.findByText(/No direct trains on this day/)).toBeVisible();
});

test("dates follow India, not the viewer's clock", () => {
  expect(istNow(Date.parse("2026-12-31T19:00:00Z"))).toBe("2027-01-01T00:30");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(runDays(["MON", "SUN"])).toBe("Mon, Sun");
});
