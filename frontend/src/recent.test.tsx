import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { rememberRoute, rememberStation } from "./recentPlaces";
import { mockApi, renderApp } from "./testing";

const place = (code: string) => ({ code, name: `${code} Jn` });
const PUNE = place("PUNE");
const CSMT = place("CSMT");

/** What happens when another tab changes the storage. */
function store(key: string, value: string) {
  localStorage.setItem(key, value);
  window.dispatchEvent(new StorageEvent("storage"));
}

const links = (title: string) =>
  within(screen.getByRole("list", { name: title }))
    .getAllByRole("link")
    .map((link) => [link.textContent, link.getAttribute("href")]);

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn(async () => {}));
  store("recent-routes", "[]");
  store("recent-stations", "[]");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a route that was opened is on the home page, without its date", async () => {
  mockApi({ "/api/trains-between": { from: PUNE, to: CSMT, date: "2026-12-30", trains: [] } });
  renderApp("/between/PUNE/CSMT?date=2026-12-30");
  await userEvent.click(await screen.findByRole("link", { name: "Live Train Status" }));
  await screen.findByRole("heading", { name: "Where is my train?" });
  expect(links("Recent routes")).toEqual([["PUNE Jn to CSMT Jn", "/between/PUNE/CSMT"]]);
});

test("a station that was opened is on the home page", async () => {
  mockApi({ "/api/stations/": { station: PUNE, updated_at: "2026-12-27T05:00:00+05:30", trains: [], unchecked: 0, complete: true } });
  renderApp("/station/PUNE");
  await screen.findByRole("heading", { name: "Trains at PUNE Jn" });
  await userEvent.click(screen.getByRole("link", { name: "Live Train Status" }));
  await screen.findByRole("heading", { name: "Where is my train?" });
  expect(links("Recent stations")).toEqual([["PUNE Jn", "/station/PUNE"]]);
});

test("a page that did not load is not remembered", async () => {
  mockApi({});
  renderApp("/station/XXXX");
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText("Recent stations")).toBeNull();
});

test("keeps the last four, newest first and without repeats", () => {
  for (const code of ["AAA", "BBB", "CCC", "DDD", "EEE", "CCC"]) rememberStation(place(code));
  rememberRoute({ from: PUNE, to: CSMT });
  rememberRoute({ from: CSMT, to: PUNE });
  rememberRoute({ from: PUNE, to: CSMT });
  mockApi({});
  renderApp();
  expect(links("Recent stations").map(([name]) => name)).toEqual(["CCC Jn", "EEE Jn", "DDD Jn", "BBB Jn"]);
  expect(links("Recent routes").map(([name]) => name)).toEqual(["PUNE Jn to CSMT Jn", "CSMT Jn to PUNE Jn"]);
});

test("keeps what another tab added", () => {
  rememberStation(PUNE);
  store("recent-stations", JSON.stringify([CSMT, PUNE]));
  rememberStation(place("NDLS"));
  mockApi({});
  renderApp();
  expect(links("Recent stations").map(([name]) => name)).toEqual(["NDLS Jn", "CSMT Jn", "PUNE Jn"]);
});

test.each(["not json", "{}", '[null, 1, {"code": 5}, {"from": {}}, {"number": "12951", "name": {}}]'])("ignores unreadable storage: %s", (value) => {
  store("recent-trains", value);
  store("recent-stations", value);
  store("recent-routes", value);
  mockApi({});
  renderApp();
  expect(screen.queryByText("Recent trains")).toBeNull();
  expect(screen.queryByText("Recent stations")).toBeNull();
  expect(screen.queryByText("Recent routes")).toBeNull();
});
