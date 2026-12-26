import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Stop, TrainStatus } from "./api";
import { checkAlert, saveAlert, type StopAlert } from "./stopAlert";
import { makeStatus, makeStop, mockApi, renderApp } from "./testing";

const NOW = Date.parse("2026-12-27T08:00:00+05:30");
const alert: StopAlert = {
  id: 1,
  train: { number: "12951", name: "Rajdhani Express" },
  date: "2026-12-26",
  station: { code: "F", name: "F Station" },
  minutes: 20,
};

const statusWith = (stop: Partial<Stop>, changes: Partial<TrainStatus> = {}) =>
  makeStatus({
    stops: [
      makeStop("A", 0, { arrival: null }),
      makeStop("F", 500, {
        status: "upcoming",
        arrival: "2026-12-27T08:10+05:30",
        actual_arrival: "2026-12-27T08:32+05:30",
        ...stop,
      }),
    ],
    ...changes,
  });

const notify = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("Notification", Object.assign(notify, { permission: "granted" }));
});

afterEach(() => {
  cleanup();
  act(() => saveAlert(null));
  notify.mockClear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each([
  ["waits while far away, using the expected time", {}, {}, null],
  ["goes off in time", { actual_arrival: "2026-12-27T08:20+05:30" }, {}, /in 20 min, at 08:20\.$/],
  ["uses the planned time without a report", { actual_arrival: null }, {}, /in 10 min, at 08:10\.$/],
  ["says when the time has gone", { actual_arrival: "2026-12-27T07:55+05:30" }, {}, /was expected .* at 07:55/],
  ["warns about an old report", { actual_arrival: null }, { stale: true }, /last report is old/],
  ["at the stop", { status: "at" }, {}, /is at F Station/],
  ["after the stop", { status: "departed" }, {}, /already reached/],
  ["diverted", { status: "skipped" }, {}, /will not call at F Station/],
  ["cancelled", {}, { state: "cancelled" }, /cancelled/],
] as [string, Partial<Stop>, Partial<TrainStatus>, RegExp | null][])("%s", (_, stop, changes, expected) => {
  const message = checkAlert(alert, statusWith(stop, changes), NOW);
  if (expected) expect(message).toMatch(expected);
  else expect(message).toBeNull();
});

test("sets an alert that stays on other pages and can be cancelled", async () => {
  mockApi({ "/api/trains/12951/status": statusWith({}) });
  renderApp("/train/12951");
  const form = within(await screen.findByRole("form", { name: "Arrival alert" }));
  expect(form.getByRole("button", { name: "Set alert" })).toBeDisabled();
  await userEvent.click(form.getByRole("combobox", { name: "Your stop" }));
  expect(screen.getAllByRole("option")).toHaveLength(1);
  await userEvent.click(screen.getByRole("option", { name: "F Station, 08:32" }));
  await userEvent.click(form.getByRole("button", { name: "Set alert" }));
  expect(await screen.findByText(/Alert set 20 min before F Station\. Expected 08:32\./)).toBeVisible();
  await userEvent.click(screen.getByRole("link", { name: "Live Train Status" }));
  await userEvent.click(screen.getByRole("button", { name: "Cancel alert" }));
  expect(screen.queryByText(/Alert set/)).toBeNull();
});

test("shows the day of a stop that is not today", async () => {
  mockApi({ "/api/trains/12951/status": statusWith({ actual_arrival: "2026-12-28T07:35+05:30" }) });
  saveAlert(alert);
  renderApp();
  expect(await screen.findByText(/Expected 07:35 on Mon,? 28 Dec\./)).toBeVisible();
});

test("goes off once and stays until dismissed", async () => {
  mockApi({ "/api/trains/12951/status": statusWith({ actual_arrival: "2026-12-27T08:15+05:30" }) });
  saveAlert(alert);
  renderApp();
  expect(await screen.findByRole("alert")).toHaveTextContent("12951 is expected at F Station in 15 min, at 08:15.");
  expect(notify).toHaveBeenCalledTimes(1);
  cleanup();
  renderApp();
  expect(notify).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("asks for a tap when the browser blocks sound, then sounds even if another tab set the alert off", async () => {
  const start = vi.fn();
  class FakeAudio {
    state = "suspended";
    destination = {};
    currentTime = 0;
    onstatechange = () => {};
    async resume() {
      this.state = "running";
      this.onstatechange();
    }
    createGain = () => ({ gain: {}, connect: vi.fn() });
    createOscillator = () => ({ frequency: {}, connect: () => ({ connect: vi.fn() }), start, stop: vi.fn() });
  }
  vi.stubGlobal("AudioContext", FakeAudio);
  mockApi({ "/api/trains/12951/status": statusWith({ actual_arrival: "2026-12-27T08:15+05:30" }) });
  saveAlert({ ...alert, minutes: 10 });
  renderApp();
  await userEvent.click(await screen.findByText(/Sound is off/));
  expect(screen.queryByText(/Sound is off/)).toBeNull();
  const fired = JSON.stringify({ ...alert, message: "Set off by another tab." });
  act(() => {
    localStorage.setItem("stop-alert", fired);
    window.dispatchEvent(new Event("storage"));
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("Set off by another tab.");
  expect(start).toHaveBeenCalledTimes(3);
});

test("stays quiet when another tab is already signalling", async () => {
  const request = vi.fn(async (_name: string, _options: unknown, run: (lock: null) => unknown) => run(null));
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { locks: { request } }));
  mockApi({ "/api/trains/12951/status": statusWith({ actual_arrival: "2026-12-27T08:15+05:30" }) });
  saveAlert(alert);
  renderApp();
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(request).toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
});

test("says when the train cannot be checked", async () => {
  mockApi({});
  saveAlert(alert);
  renderApp();
  await waitFor(() => expect(screen.getByText(/Could not check the train/)).toBeVisible());
});
