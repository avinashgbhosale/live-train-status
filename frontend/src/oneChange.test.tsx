import { cleanup, screen, within } from "@testing-library/react";
import { onlineManager } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { mockApi, renderApp } from "./testing";

const PUNE = { code: "PUNE", name: "Pune Jn" };
const DDU = { code: "DDU", name: "Pt Deen Dayal Upadhyaya Jn" };
const GHY = { code: "GHY", name: "Guwahati" };
const ENDS = { from: PUNE, to: GHY, date: "2026-12-27" };

const leg = (number: string, from: object, to: object, departs: string, arrives: string, start: string | null) => ({
  number,
  name: `Train ${number}`,
  from,
  to,
  departs: `2026-12-${departs}+05:30`,
  arrives: `2026-12-${arrives}+05:30`,
  minutes: 600,
  km: 900,
  run_days: [],
  classes: [],
  start_date: start,
});

const JOURNEY = {
  trains: [
    leg("11401", PUNE, DDU, "27T21:05", "28T22:58", "2026-12-27"),
    leg("12424", DDU, GHY, "29T01:20", "29T19:10", "2026-12-28"),
  ],
  wait: 142,
  minutes: 2765,
};

const button = () => screen.findByRole("button", { name: "Find journeys with one change" });

const past = (...delays: number[]) => ({
  runs: delays.map((delay) => ({ start_date: "2026-12-25", state: "arrived", delays: { DDU: delay } })),
  unchecked: 0,
});

function show(reply: object | null, delays?: object) {
  const api = mockApi({
    ...(reply && { "/api/trains-between/one-change": { ...ENDS, unchecked: 0, ...reply } }),
    ...(delays && { "/api/trains/11401/delays": delays }),
    "/api/trains-between/live": { date: ENDS.date, trains: {}, yesterday: [], unchecked: 0 },
    "/api/trains-between?": { ...ENDS, trains: [] },
  });
  renderApp("/between/PUNE/GHY");
  return api;
}

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn(async () => {}));
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T06:30:00Z") });
});

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("looks only when asked, and shows both trains and the wait", async () => {
  const api = show({ journeys: [JOURNEY] });
  const asked = () => api.mock.calls.filter(([url]) => url.includes("one-change")).length;
  const find = await button();
  expect(asked()).toBe(0);
  await userEvent.click(find);
  const [row] = within(await screen.findByRole("list", { name: "Journeys with one change" })).getAllByRole("listitem");
  expect(asked()).toBe(1);
  expect(row).toHaveTextContent("46 h 5 min, change at Pt Deen Dayal Upadhyaya Jn");
  expect(row).toHaveTextContent("2 h 22 min between trains");
  const [first, second] = within(row).getAllByRole("link");
  expect(first).toHaveAttribute("href", "/train/11401?date=2026-12-27&from=PUNE&to=DDU");
  expect(second).toHaveAttribute("href", "/train/12424");
  expect(second).toHaveTextContent("29 Dec");
  expect(screen.getByRole("heading", { name: "With one change" })).toHaveFocus();
  expect(screen.getByText(/the second will not wait/)).toBeVisible();
});

test.each([
  [past(47, 0, 9), "On 3 recent runs, the first train arrived in time for this change, up to 47 min late."],
  [past(0, -4), "On 2 recent runs, the first train arrived in time for this change."],
  [past(142), "On 1 recent run, the first train arrived in time for this change, up to 2 h 22 min late."],
  [past(143), "Risky: on 1 recent run, the first train arrived after the second was due to leave. It was up to 2 h 23 min late."],
  [past(20, 150, 160), "Risky: on 2 of 3 recent runs, the first train arrived after the second was due to leave. It was up to 2 h 40 min late."],
  [past(150, 160), "Risky: on both recent runs, the first train arrived after the second was due to leave. It was up to 2 h 40 min late."],
  [past(150, 160, 170), "Risky: on all 3 recent runs, the first train arrived after the second was due to leave. It was up to 2 h 50 min late."],
  [{ ...past(38), unchecked: 3 }, "On 1 recent run, the first train arrived in time for this change, up to 38 min late. 3 runs could not be checked."],
  [{ runs: [], unchecked: 1 }, "No recent runs of the first train to compare. 1 run could not be checked."],
  [{ runs: [{ start_date: "2026-12-25", state: "cancelled", delays: {} }], unchecked: 0 }, "No recent runs of the first train to compare."],
  [undefined, "The first train's recent runs could not be checked."],
])("compares the wait with recent runs %#", async (delays, text) => {
  show({ journeys: [JOURNEY] }, delays);
  await userEvent.click(await button());
  expect(await screen.findByText(text)).toBeVisible();
});

test("shows the journeys again after going back from a train", async () => {
  show({ journeys: [JOURNEY] });
  await userEvent.click(await button());
  await userEvent.click(await screen.findByRole("link", { name: /11401/ }));
  await userEvent.click(screen.getByText("Browser back"));
  expect(await screen.findByRole("link", { name: /11401/ })).toBeVisible();
});

test("says when nothing was found and when timetables are missing", async () => {
  show({ journeys: [], unchecked: 2 });
  await userEvent.click(await button());
  expect(await screen.findByText(/No journey with one change was found.*could not be loaded/)).toBeVisible();
});

test("offers another try after a failure, and keeps the focus", async () => {
  const api = show(null);
  await userEvent.click(await button());
  const again = await screen.findByRole("button", { name: "Try again" });
  api.mockImplementation(async (url: string) => {
    const reply = url.includes("one-change") ? { ...ENDS, unchecked: 0, journeys: [JOURNEY] } : past(0);
    return new Response(JSON.stringify(reply));
  });
  await userEvent.click(again);
  expect(await screen.findByRole("link", { name: /11401/ })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(screen.getByRole("heading", { name: "With one change" })).toHaveFocus();
});

test("starts closed when the same route is searched again", async () => {
  show({ journeys: [JOURNEY] });
  await userEvent.click(await button());
  await screen.findByRole("link", { name: /11401/ });
  await userEvent.click(screen.getByRole("button", { name: "Find trains" }));
  expect(await button()).toBeVisible();
  expect(screen.queryByRole("link", { name: /11401/ })).toBeNull();
});

test("says when there is no connection, and searches once it is back", async () => {
  show({ journeys: [JOURNEY] });
  const find = await button();
  onlineManager.setOnline(false);
  await userEvent.click(find);
  expect(await screen.findByText(/No connection/)).toBeVisible();
  onlineManager.setOnline(true);
  expect(await screen.findByRole("link", { name: /11401/ })).toBeVisible();
});
