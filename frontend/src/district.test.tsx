import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { DistrictTrain, DistrictTrains } from "./api";
import { groupTrains } from "./districtMap";
import { mockApi, renderApp } from "./testing";

vi.mock("./components/DistrictMap", () => ({ default: () => <p>The map</p> }));

const PUNE = { id: "maharashtra-pune", name: "Pune", state: "Maharashtra" };
const DISTRICTS = [
  PUNE,
  { id: "maharashtra-nagpur", name: "Nagpur", state: "Maharashtra" },
  { id: "bihar-patna", name: "Patna", state: "Bihar" },
];

const makeTrain = (number: string, changes: Partial<DistrictTrain> = {}): DistrictTrain => ({
  number,
  name: "Express",
  source: { code: "CSMT", name: "Mumbai CSMT" },
  destination: { code: "PUNE", name: "Pune Jn" },
  start_date: "2026-12-26",
  old_timetable: null,
  position: {
    station: { code: "KK", name: "Khadki" },
    kind: "passed",
    time: "10:00",
    ahead_km: 0,
    km: 180,
    point: [18.56, 73.84],
  },
  delay: 32,
  next_stop: { code: "PUNE", name: "Pune Jn", expected: "2026-12-27T10:20+05:30" },
  updated_at: new Date(Date.now() - 5 * 60_000).toISOString(),
  ...changes,
});

const reply = (changes: Partial<DistrictTrains> = {}) => ({
  "/api/districts/maharashtra-pune/trains": {
    updated_at: "2026-12-27T10:08:00+05:30",
    trains: [makeTrain("12123")],
    unreported: [],
    unchecked: 0,
    stations_unchecked: 0,
    ...changes,
  },
  "/api/districts/maharashtra-pune": { ...PUNE, outline: [] },
  "/api/districts": DISTRICTS,
});

beforeEach(() => vi.stubGlobal("scrollTo", vi.fn()));
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

test("choosing a state and district shows its trains", async () => {
  mockApi(reply());
  renderApp();
  await userEvent.click(screen.getByRole("link", { name: "Choose a district" }));
  await userEvent.click(await screen.findByRole("button", { name: "Show trains" }));
  expect(screen.getByText("Choose a state from the list.")).toBeVisible();
  await userEvent.type(screen.getByRole("combobox", { name: "State" }), "mah{Enter}");
  await userEvent.click(screen.getByRole("combobox", { name: "District" }));
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Nagpur", "Pune"]);
  await userEvent.click(screen.getByRole("option", { name: "Pune" }));
  await userEvent.click(screen.getByRole("button", { name: "Show trains" }));

  expect(screen.getByTestId("address")).toHaveTextContent("/district/maharashtra-pune");
  expect(await screen.findByText(/^1 train with a report from the last hour, as of 10:08/)).toBeVisible();
  const train = screen.getByRole("link", { name: /12123/ });
  for (const text of ["Passed Khadki, 32 min late", "Next stop Pune Jn, expected 10:20", "Reported 5 min ago"])
    expect(train).toHaveTextContent(text);
  expect(train).toHaveAttribute("href", "/train/12123?date=2026-12-26");
  expect(document.title).toBe("Trains in Pune, Maharashtra | Live Train Status");
});

test("another state clears the district", async () => {
  mockApi(reply());
  renderApp("/district/maharashtra-pune");
  const district = await screen.findByRole("combobox", { name: "District" });
  expect(district).toHaveValue("Pune");
  await userEvent.clear(screen.getByRole("combobox", { name: "State" }));
  await userEvent.type(screen.getByRole("combobox", { name: "State" }), "bih{Enter}");
  expect(district).toHaveValue("");
});

test("trains without a recent report are listed apart", async () => {
  const silent = makeTrain("71415", { position: null, delay: null, next_stop: null, updated_at: null });
  mockApi(reply({ trains: [], unreported: [silent], unchecked: 2, stations_unchecked: 1 }));
  renderApp("/district/maharashtra-pune");
  const list = await screen.findByRole("list", { name: "Trains without a recent report" });
  expect(within(list).getByRole("link")).toHaveTextContent("No live report");
  expect(screen.getByText(/^No trains with a report/)).toBeVisible();
  expect(screen.getByText(/did not load for 2 trains\. The list of trains did not load for 1 station\./)).toBeVisible();
});

test("an unknown district says so and keeps the form", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/districts"
        ? new Response(JSON.stringify(DISTRICTS))
        : new Response(JSON.stringify({ detail: "That district was not found." }), { status: 404 }),
    ),
  );
  renderApp("/district/nowhere");
  expect(await screen.findByText("That district was not found.")).toBeVisible();
  expect(await screen.findByRole("combobox", { name: "State" })).toBeVisible();
});

test("trains that would overlap on the map share a marker", () => {
  const at = (number: string, lng: number | null) => {
    const train = makeTrain(number);
    return { ...train, position: train.position && { ...train.position, point: lng === null ? null : ([0, lng] as [number, number]) } };
  };
  const groups = groupTrains([at("1", 0), at("2", 10), at("3", 100), at("4", null)], ([y, x]) => ({ x, y }));
  expect(groups.map(({ trains }) => trains.map(({ number }) => number))).toEqual([["1", "2"], ["3"]]);
});
