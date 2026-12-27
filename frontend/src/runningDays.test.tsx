import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { StatusBoard } from "./components/StatusBoard";
import { summary } from "./format";
import { makeStatus } from "./testing";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T09:00:00+05:30") });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const off = makeStatus({
  state: "not_running",
  position: null,
  next_stop: null,
  start_date: "2026-12-27",
  next_run: "2026-12-28T16:45+05:30",
});
const board = (status = off) => render(<StatusBoard status={status} refreshing={false} onRefresh={() => {}} />);

test("a train that does not run today says when it next leaves", () => {
  board();
  expect(screen.getByText(/^Runs on Mon, Sat/)).toHaveTextContent(
    "Runs on Mon, Sat. Next due to leave A Station at 16:45 on Mon, 28 Dec",
  );
  expect(summary(off)).toBe("Does not run on this day, next due to leave at 16:45 on Mon, 28 Dec");
});

test("a daily train only says so", () => {
  board({ ...off, run_days: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] });
  expect(screen.getByText("Runs daily")).toBeVisible();
  expect(screen.queryByText(/Next due/)).toBeNull();
});

test("the run on screen is not also given as the next one", () => {
  board({ ...off, state: "not_started", start_date: "2026-12-28" });
  expect(screen.getByText("Starts at 18:02")).toBeVisible();
  expect(screen.queryByText(/Next due/)).toBeNull();
});

test("a time that has passed, or is not known, is left out", () => {
  const passed = { ...off, next_run: "2026-12-27T08:59+05:30" };
  board(passed);
  expect(screen.getByText("Runs on Mon, Sat")).toBeVisible();
  expect(summary(passed)).toBe("Does not run on this day");
  expect(summary({ ...off, next_run: null })).toBe("Does not run on this day");
});
