import { cleanup, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { makeStatus, mockApi, renderApp } from "./testing";

const WARNING = /Old timetable from 2018. Times and delay can be wrong/;
const MEMU = { number: "63226", name: "Varanasi Patna Memu", old_timetable: 2018 };
const BSB = { code: "BSB", name: "Varanasi Jn" };
const PNBE = { code: "PNBE", name: "Patna Jn" };

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

test("a train's page warns about an old timetable", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  mockApi({ "/api/trains": makeStatus(MEMU) });
  renderApp("/train/63226");
  expect(await screen.findByText(WARNING)).toHaveTextContent("Check with the station or call 139.");
  cleanup();
  mockApi({ "/api/trains": makeStatus() });
  renderApp("/train/12951");
  await screen.findByRole("heading", { name: /12951/ });
  expect(screen.queryByText(/Old timetable/)).toBeNull();
});

test("a station board marks trains with an old timetable", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  const train = {
    ...MEMU,
    source: BSB,
    destination: PNBE,
    start_date: "2026-12-27",
    arrival: null,
    departure: "2026-12-27T13:40+05:30",
    expected_arrival: null,
    expected_departure: null,
    delay: null,
    platform: null,
    state: "planned",
  };
  mockApi({ "/api/stations/": { station: BSB, trains: [train], unchecked: 0, complete: true } });
  renderApp("/station/BSB");
  expect(await screen.findByRole("link", { name: /63226/ })).toHaveTextContent(WARNING);
});

test("trains between stations are marked", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  const journey = {
    ...MEMU,
    from: BSB,
    to: PNBE,
    departs: "2099-12-28T13:40+05:30",
    arrives: "2099-12-28T23:55+05:30",
    minutes: 615,
    km: 230,
    run_days: ["MON"],
    classes: null,
    start_date: "2099-12-28",
    unconfirmed: false,
    live: null,
  };
  mockApi({
    "/api/trains-between/unlisted": { date: "2099-12-28", trains: [journey], unchecked: 0, without_live: 0, complete: true },
    "/api/trains-between?": { from: BSB, to: PNBE, date: "2099-12-28", trains: [] },
  });
  renderApp("/between/BSB/PNBE?date=2099-12-28");
  expect(await screen.findByRole("link", { name: /63226/ })).toHaveTextContent(WARNING);
});
