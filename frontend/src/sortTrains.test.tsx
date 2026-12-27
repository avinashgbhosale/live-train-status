import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Journey, LiveTimes } from "./api";
import { makeStatus, mockApi, renderApp } from "./testing";

const FROM = { code: "NDLS", name: "New Delhi" };
const TO = { code: "CNB", name: "Kanpur Central" };

const make = (number: string, departs: string, arrives: string, minutes: number): Journey => ({
  number,
  name: "Express",
  from: FROM,
  to: TO,
  departs: `2026-12-27T${departs}+05:30`,
  arrives: `2026-12-27T${arrives}+05:30`,
  minutes,
  km: 440,
  run_days: ["SUN"],
  classes: [],
  start_date: "2026-12-27",
  unconfirmed: false,
  old_timetable: null,
});

const TRAINS: Journey[] = [
  make("10000", "06:00", "11:00", 300),
  make("10001", "13:00", "20:00", 420),
  { ...make("10002", "14:00", "19:00", 300), classes: ["SL", "3A"] },
  make("10003", "15:00", "19:30", 270),
];

const live = (changes: Partial<LiveTimes>): LiveTimes => ({
  state: "expected",
  delay: 0,
  expected_departure: null,
  expected_arrival: null,
  platform: null,
  ...changes,
});

function show(trains: Record<string, LiveTimes> = {}) {
  mockApi({
    "/api/trains-between/live": { date: "2026-12-27", trains, yesterday: [], unchecked: 0 },
    "/api/trains-between": { from: FROM, to: TO, date: "2026-12-27", trains: TRAINS },
    "/api/trains/": makeStatus(),
  });
  renderApp("/between/NDLS/CNB");
}

const order = () =>
  within(screen.getByRole("list", { name: "Trains" }))
    .getAllByRole("link")
    .map((link) => link.textContent?.slice(0, 5));

async function sortBy(name: string) {
  await userEvent.click(await screen.findByRole("combobox", { name: "Sort by" }));
  await userEvent.click(screen.getByRole("option", { name }));
}

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T06:30:00Z") });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("sorts by arrival and travel time, and back", async () => {
  show();
  await screen.findByText(/^Live times/);
  expect(order()).toEqual(["10001", "10002", "10003"]);
  await sortBy("Arrival");
  expect(order()).toEqual(["10002", "10003", "10001"]);
  await sortBy("Travel time");
  expect(order()).toEqual(["10003", "10002", "10001"]);
  await sortBy("Departure");
  expect(order()).toEqual(["10001", "10002", "10003"]);
});

test("uses the live arrival, and puts cancelled trains last", async () => {
  show({ 10002: live({ expected_arrival: "2026-12-27T21:00+05:30" }), 10003: live({ state: "cancelled", delay: null }) });
  await screen.findByText("Cancelled");
  await sortBy("Arrival");
  expect(order()).toEqual(["10001", "10002", "10003"]);
  await sortBy("Travel time");
  expect(order()).toEqual(["10002", "10001", "10003"]);
});

test("keeps the order with earlier trains, and after going back", async () => {
  show();
  await sortBy("Travel time");
  await userEvent.click(await screen.findByRole("button", { name: "Show 1 due to leave earlier today" }));
  expect(order()).toEqual(["10003", "10000", "10002", "10001"]);
  await userEvent.click(screen.getByRole("link", { name: /10002/ }));
  await userEvent.click(screen.getByRole("button", { name: "Browser back" }));
  expect(await screen.findByRole("combobox", { name: "Sort by" })).toHaveTextContent("Travel time");
  expect(order()).toEqual(["10003", "10000", "10002", "10001"]);
});

test("lists only trains with the chosen class, also after going back", async () => {
  show();
  await screen.findByText(/^Live times/);
  await userEvent.click(screen.getByRole("combobox", { name: "Class" }));
  await userEvent.click(screen.getByRole("option", { name: "Sleeper (SL)" }));
  expect(order()).toEqual(["10002"]);
  expect(screen.getByText("1 train listed with this class. Check it when you book.")).toBeVisible();
  expect(screen.queryByRole("button", { name: /due to leave earlier/ })).toBeNull();
  await userEvent.click(screen.getByRole("link", { name: /10002/ }));
  await userEvent.click(screen.getByRole("button", { name: "Browser back" }));
  expect(await screen.findByRole("combobox", { name: "Class" })).toHaveTextContent("Sleeper (SL)");
  await userEvent.click(screen.getByRole("combobox", { name: "Class" }));
  await userEvent.click(screen.getByRole("option", { name: "Second AC (2A)" }));
  expect(screen.getByText("0 trains listed with this class. Check it when you book.")).toBeVisible();
  await userEvent.click(screen.getByRole("combobox", { name: "Class" }));
  await userEvent.click(screen.getByRole("option", { name: "Any class" }));
  expect(order()).toEqual(["10001", "10002", "10003"]);
});
