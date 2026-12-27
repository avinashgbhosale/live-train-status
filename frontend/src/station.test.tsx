import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { BoardTrain } from "./api";
import { KeepPlace } from "./components/KeepPlace";
import { mockApi, renderApp } from "./testing";

const PUNE = { code: "PUNE", name: "Pune Jn" };

const makeTrain = (changes: Partial<BoardTrain>): BoardTrain => ({
  number: "12138",
  name: "Punjab Mail",
  source: { code: "FZR", name: "Firozpur" },
  destination: { code: "CSMT", name: "Mumbai CSMT" },
  start_date: "2026-12-26",
  old_timetable: null,
  arrival: "2026-12-27T04:55+05:30",
  departure: "2026-12-27T05:10+05:30",
  expected_arrival: "2026-12-27T05:16+05:30",
  expected_departure: "2026-12-27T05:31+05:30",
  delay: 21,
  platform: 3,
  state: "expected",
  ...changes,
});

const board = (trains: BoardTrain[], unchecked = 0, complete = true) => ({
  "/api/stations/": { station: PUNE, updated_at: "2026-12-27T05:00:00+05:30", trains, unchecked, complete },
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

test("says when trains can be missing", async () => {
  mockApi(board([], 0, false));
  renderApp("/station/PUNE");
  expect(await screen.findByText(/Some trains can be missing/)).toBeVisible();
  expect(await screen.findByText("No trains found for the next 2 hours.")).toBeVisible();
  expect(screen.queryByText(/No trains are due here/)).toBeNull();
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

const LATE = makeTrain({
  number: "22158",
  arrival: "2026-12-27T01:45+05:30",
  departure: "2026-12-27T01:50+05:30",
  expected_arrival: "2026-12-27T05:20+05:30",
  expected_departure: "2026-12-27T05:25+05:30",
  delay: 215,
});
const NEXT = makeTrain({ number: "12126", expected_arrival: "2026-12-27T05:40+05:30" });

test("adds very late trains by expected time, keeping the board's row for one in both", async () => {
  mockApi({
    "/api/stations/PUNE/late": { ...board([LATE, makeTrain({ delay: 99 })], 3)["/api/stations/"] },
    ...board([makeTrain({}), NEXT]),
  });
  renderApp("/station/PUNE");
  expect(await screen.findByRole("link", { name: /22158/ })).toHaveTextContent("3 h 35 min late");
  const links = within(screen.getByRole("list", { name: "Trains" })).getAllByRole("link");
  expect(links.map((link) => link.textContent?.slice(0, 5))).toEqual(["12138", "22158", "12126"]);
  expect(links[0]).toHaveTextContent("21 min late");
  expect(screen.getByText(/3 of them could not be checked/)).toBeVisible();
});

describe("filter", () => {
  const TRAINS = [
    makeTrain({ number: "12138", name: "Punjab Mail", destination: { code: "CSMT", name: "Mumbai CSMT" } }),
    makeTrain({ number: "12627", name: "Karnataka SF Express", source: { code: "SBC", name: "KSR Bengaluru" } }),
    makeTrain({ number: "22158", name: "Chennai - Mumbai Mail", source: { code: "MS", name: "Chennai Egmore" } }),
  ];
  const numbers = () => screen.queryAllByRole("link", { name: /^\d{5}/ }).map((link) => link.textContent?.slice(0, 5));

  beforeEach(async () => {
    mockApi(board(TRAINS));
    renderApp("/station/PUNE");
    await screen.findByText("3 trains");
  });

  test.each([
    ["1262", ["12627"]],
    ["sbc", ["12627"]],
    ["MAIL  chen", ["22158"]],
    ["express, karnataka", ["12627"]],
    ["ennai", []],
    ["-", ["12138", "12627", "22158"]],
  ])("%s", async (text, expected) => {
    await userEvent.type(screen.getByLabelText(/^Filter/), text);
    expect(numbers()).toEqual(expected);
    expect(!!screen.queryByText(/No train here matches/)).toBe(!expected.length);
  });

  test("clears and keeps the focus", async () => {
    await userEvent.type(screen.getByLabelText(/^Filter/), "karn");
    expect(screen.getByText("1 of 3 trains")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(numbers()).toHaveLength(3);
    expect(screen.getByLabelText(/^Filter/)).toHaveFocus();
  });
});

test("shows the board while late trains are checked and if that fails", async () => {
  let fail = () => {};
  vi.stubGlobal("fetch", vi.fn((url: string) =>
    url.endsWith("/late")
      ? new Promise<Response>((resolve) => {
          fail = () => resolve(new Response(JSON.stringify({ detail: "No answer" }), { status: 502 }));
        })
      : Promise.resolve(new Response(JSON.stringify(board([])["/api/stations/"]))),
  ));
  renderApp("/station/PUNE");
  expect(await screen.findByText(/Checking for trains running more than 1 hour late/)).toBeVisible();
  expect(screen.queryByText(/No trains are due here/)).toBeNull();
  fail();
  expect(await screen.findByText(/more than 1 hour late could not be checked/)).toBeVisible();
  expect(screen.getByText(/No trains are due here/)).toBeVisible();
});

test("a train being read stays in place when others are added above it", () => {
  const scrollBy = vi.fn();
  vi.stubGlobal("scrollBy", scrollBy);
  // jsdom has no layout, so each row is 100 px high.
  const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return { top: [...(this.parentElement?.children ?? [])].indexOf(this) * 100 } as DOMRect;
  });
  const list = (names: string[]) => (
    <KeepPlace>
      <ol>
        {names.map((name) => (
          <li key={name}>
            <a href="/">{name}</a>
          </li>
        ))}
      </ol>
    </KeepPlace>
  );
  const { rerender } = render(list(["A", "B"]));
  rerender(list(["new", "A", "B"]));
  expect(scrollBy).not.toHaveBeenCalled();
  screen.getByText("B").focus();
  rerender(list(["newer", "new", "A", "B"]));
  expect(scrollBy).toHaveBeenCalledExactlyOnceWith(0, 100);
  spy.mockRestore();
});
