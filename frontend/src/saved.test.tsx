import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { makeStatus, mockApi, renderApp } from "./testing";

beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  localStorage.setItem("saved-trains", JSON.stringify([{ number: "19019", name: "Rajdhani Express" }]));
  localStorage.setItem("recent-trains", JSON.stringify([{ number: "12123", name: "Deccan Queen" }]));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const card = () => screen.findByRole("link", { name: /^19019/ });

test.each([
  ["running", {}, "Passed Kapren, 1 h 15 min late"],
  ["running without a recent report", { stale: true }, "Passed Kapren, no recent report"],
  ["cancelled", { state: "cancelled", position: null }, "Cancelled"],
  ["running to an old timetable", { old_timetable: 2018 }, "Passed Kapren, 1 h 15 min late. Old timetable from 2018. Times and delay can be wrong."],
] as const)("a saved train shows its status when %s", async (_, changes, text) => {
  const api = mockApi({ "/api/trains/19019/status": makeStatus(changes) });
  renderApp();
  expect(await screen.findByText(text)).toBeVisible();
  expect(await card()).toHaveTextContent(text);
  expect(api.mock.calls.map(([url]) => url)).toEqual(["/api/trains/19019/status"]);
});

test("a saved train still opens when its status does not load", async () => {
  mockApi({});
  renderApp();
  expect(await screen.findByText("Live status is not available")).toBeVisible();
  expect(await card()).toHaveAttribute("href", "/train/19019");
});

test("a saved train that fails to open is asked for once", async () => {
  const api = mockApi({});
  renderApp("/train/19019");
  expect(await screen.findByRole("alert")).toHaveTextContent("not found");
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(api).toHaveBeenCalledTimes(1);
  expect(await card()).toBeVisible();
});
