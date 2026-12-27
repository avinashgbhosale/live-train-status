import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Journey } from "./api";
import { makeStatus, makeStop, mockApi, renderApp } from "./testing";
import { findTrip, journeyLink } from "./trip";

const STATUS = makeStatus({
  stops: [
    makeStop("A", 0, { arrival: null }),
    makeStop("B", 100, { platform: 4, delay: -4 }),
    makeStop("D", 300, { status: "upcoming", delay: 0, platform: null }),
    makeStop("F", 500, {
      status: "upcoming",
      arrival: "2026-12-27T08:10+05:30",
      actual_arrival: "2026-12-27T08:32+05:30",
      delay: 22,
    }),
  ],
});

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T14:00:00Z") });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("shows both stations with the delay in leaving the first, and marks them in the list", async () => {
  mockApi({ "/api/trains/12951/status": STATUS });
  renderApp("/train/12951?date=2026-12-26&from=B&to=F");
  const trip = within(await screen.findByRole("region", { name: "Your trip" }));
  expect(trip.getByText("Left, 10 min late")).toBeVisible();
  expect(trip.getByText("Platform 4")).toBeVisible();
  expect(trip.getByText("08:32")).toHaveTextContent("08:3208:10 Sun, 27 Dec");
  expect(trip.getByText("22 min late")).toBeVisible();
  expect(screen.getByText("You get on here").closest("li")).toHaveTextContent("B Station");
  expect(screen.getByText("You get off here").closest("li")).toHaveTextContent("F Station");
});

test("starts the alert and recent delays at the station where the user gets off", async () => {
  const runs = [{ start_date: "2026-12-25", state: "arrived", delays: { D: 7, F: 109 } }];
  mockApi({ "/api/trains/12951/status": STATUS, "/api/trains/12951/delays": { runs, unchecked: 0 } });
  renderApp("/train/12951?date=2026-12-26&from=A&to=D");
  expect(await screen.findByRole("combobox", { name: "Your stop" })).toHaveTextContent("D Station");
  expect(screen.getByRole("button", { name: "Set alert" })).toBeEnabled();
  await userEvent.click(screen.getByRole("button", { name: "Show recent delays" }));
  expect(await screen.findByText("7 min late")).toBeVisible();
});

test("keeps the trip when another run is chosen", async () => {
  mockApi({ "/api/trains/12951/status": STATUS });
  renderApp("/train/12951?date=2026-12-26&from=B&to=F");
  await userEvent.click(await screen.findByRole("button", { name: /25 Dec/ }));
  expect(screen.getByTestId("address")).toHaveTextContent("/train/12951?date=2026-12-25&from=B&to=F");
  expect(await screen.findByRole("region", { name: "Your trip" })).toBeVisible();
});

test("names the stations when their times are missing", async () => {
  const [a, b, d, f] = STATUS.stops;
  const stops = [a, { ...b, departure: null }, d, { ...f, arrival: null, actual_arrival: null }];
  mockApi({ "/api/trains/12951/status": { ...STATUS, stops } });
  renderApp("/train/12951?from=B&to=F");
  const trip = within(await screen.findByRole("region", { name: "Your trip" }));
  expect(trip.getByText("B Station B")).toBeVisible();
  expect(trip.getByText("18:12")).toBeVisible();
  expect(trip.getByText("Left")).toBeVisible();
  expect(trip.getByText("F Station F")).toBeVisible();
});

test("says when the train misses a station", async () => {
  const [a, b, d, f] = STATUS.stops;
  mockApi({ "/api/trains/12951/status": { ...STATUS, stops: [a, b, { ...d, status: "skipped" }, f] } });
  renderApp("/train/12951?from=B&to=D");
  const trip = within(await screen.findByRole("region", { name: "Your trip" }));
  expect(trip.getByText("Not served, train diverted")).toBeVisible();
});

test.each([
  ["", STATUS],
  ["?from=B", STATUS],
  ["?from=B&to=NONE", STATUS],
  ["?from=F&to=B", STATUS],
  ["?from=B&to=B", STATUS],
  ["?from=B&to=F", { ...STATUS, state: "cancelled" }],
])("leaves the trip out %#", async (search, status) => {
  mockApi({ "/api/trains/12951/status": status });
  renderApp(`/train/12951${search}`);
  expect(await screen.findByRole("heading", { name: "Stations" })).toBeVisible();
  expect(screen.queryByRole("region", { name: "Your trip" })).toBeNull();
  expect(screen.queryByText("You get on here")).toBeNull();
});

test("finds the stop after the start when a train calls twice", () => {
  const stops = [makeStop("X", 0), makeStop("B", 10), makeStop("X", 20)];
  expect(findTrip(stops, "B", "X")?.off).toBe(stops[2]);
});

test("links to a run only once its day has come", () => {
  const journey = { number: "12951", from: { code: "B" }, to: { code: "F" }, start_date: "2026-12-27" } as Journey;
  expect(journeyLink(journey, "2026-12-26")).toBe("/train/12951");
  expect(journeyLink(journey, "2026-12-27")).toBe("/train/12951?date=2026-12-27&from=B&to=F");
  expect(journeyLink({ ...journey, start_date: null }, "2026-12-27")).toBe("/train/12951");
});
