import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { BoardTrain } from "./api";
import { mockApi, renderApp } from "./testing";

const PUNE = { code: "PUNE", name: "Pune Jn" };

const makeTrain = (changes: Partial<BoardTrain>): BoardTrain => ({
  number: "12138",
  name: "Punjab Mail",
  source: { code: "FZR", name: "Firozpur" },
  destination: { code: "CSMT", name: "Mumbai CSMT" },
  start_date: "2026-12-26",
  arrival: "2026-12-27T04:55+05:30",
  departure: "2026-12-27T05:10+05:30",
  expected_arrival: "2026-12-27T05:16+05:30",
  expected_departure: "2026-12-27T05:31+05:30",
  delay: 21,
  platform: 3,
  state: "expected",
  ...changes,
});

const board = (trains: BoardTrain[], unchecked = 0) => ({
  "/api/stations/": { station: PUNE, updated_at: "2026-12-27T05:00:00+05:30", trains, unchecked },
});

beforeEach(() => vi.stubGlobal("scrollTo", vi.fn(async () => {})));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("opens the board for a chosen station", async () => {
  mockApi({ ...board([]), "/api/stations?": [PUNE] });
  renderApp();
  const form = within(screen.getByRole("form", { name: "Station board" }));
  await userEvent.click(form.getByRole("button", { name: "Show trains" }));
  expect(form.getByText("Choose a station from the list.")).toBeVisible();
  await userEvent.type(form.getByRole("combobox"), "pune");
  await userEvent.click(await screen.findByRole("option", { name: /Pune Jn/ }));
  await userEvent.click(form.getByRole("button", { name: "Show trains" }));
  expect(screen.getByTestId("address")).toHaveTextContent("/station/PUNE");
  expect(await screen.findByText(/No trains are due here/)).toBeVisible();
});

test("shows expected and planned times and opens the right run", async () => {
  mockApi(board([makeTrain({})], 2));
  renderApp("/station/PUNE");
  const train = await screen.findByRole("link", { name: /12138/ });
  for (const text of ["05:16", "04:55", "21 min late", "Platform 3"]) expect(train).toHaveTextContent(text);
  expect(train).toHaveAttribute("href", "/train/12138?date=2026-12-26");
  expect(screen.getByText("2 trains are missing because live status did not load.")).toBeVisible();
});

test.each([
  [{ state: "cancelled" }, "Cancelled"],
  [{ state: "diverted" }, "Diverted, will not call here"],
  [{ state: "planned", delay: null }, "No live report"],
  [{ state: "at", delay: 0 }, "At the station, on time"],
  [{ arrival: null, expected_arrival: null }, "Starts here"],
  [{ departure: null, expected_departure: null }, "Ends here"],
] as [Partial<BoardTrain>, string][])("%o shows %s", async (changes, text) => {
  mockApi(board([makeTrain(changes)]));
  renderApp("/station/PUNE");
  expect(await screen.findByText(text)).toBeVisible();
});
