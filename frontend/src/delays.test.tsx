import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { makeStatus, mockApi, renderApp } from "./testing";

const STATUS = { "/api/trains/12951/status": makeStatus() };

beforeEach(() => vi.stubGlobal("scrollTo", vi.fn()));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openDelays() {
  renderApp("/train/12951");
  await userEvent.click(await screen.findByRole("button", { name: "Show recent delays" }));
  return within(screen.getByRole("region", { name: "Recent delays" }));
}

const lines = (panel: Awaited<ReturnType<typeof openDelays>>) =>
  panel.getAllByRole("listitem").map((item: HTMLElement) => item.textContent);

test("shows the delay at the last station, then at a chosen one", async () => {
  const runs = [
    { start_date: "2026-12-26", state: "running", delays: { B: 5 } },
    { start_date: "2026-12-25", state: "arrived", delays: { B: 0, F: 109 } },
    { start_date: "2026-12-24", state: "cancelled", delays: {} },
  ];
  const fetchMock = mockApi({ ...STATUS, "/api/trains/12951/delays": { runs, unchecked: 1 } });
  const panel = await openDelays();
  await panel.findByText("1 h 49 min late");
  expect(lines(panel)).toEqual([
    expect.stringContaining("No report yet"),
    expect.stringContaining("1 h 49 min late"),
    expect.stringContaining("Cancelled"),
  ]);
  expect(panel.getByText("1 run could not be checked.")).toBeVisible();

  await userEvent.click(panel.getByRole("combobox", { name: "Station" }));
  await userEvent.click(screen.getByRole("option", { name: "B Station" }));
  expect(lines(panel).slice(0, 2)).toEqual([
    expect.stringContaining("5 min late"),
    expect.stringContaining("On time"),
  ]);
  expect(fetchMock.mock.calls.filter(([url]) => url.endsWith("/delays"))).toHaveLength(1);
});

test("says when there were no runs", async () => {
  mockApi({ ...STATUS, "/api/trains/12951/delays": { runs: [], unchecked: 0 } });
  const panel = await openDelays();
  expect(await panel.findByText(/did not run in the last 4 days/)).toBeVisible();
});

test("offers another try after an error", async () => {
  mockApi(STATUS);
  const panel = await openDelays();
  expect(await panel.findByRole("button", { name: "Try again" })).toBeVisible();
});

test("keeps the station when another run is chosen", async () => {
  const runs = [{ start_date: "2026-12-25", state: "arrived", delays: { B: 5, F: 109 } }];
  mockApi({ ...STATUS, "/api/trains/12951/delays": { runs, unchecked: 0 } });
  const panel = await openDelays();
  const station = panel.getByRole("combobox", { name: "Station" });
  expect(station).toHaveFocus();
  await userEvent.click(station);
  await userEvent.click(screen.getByRole("option", { name: "B Station" }));
  await userEvent.click(screen.getByRole("button", { name: /25 Dec/ }));
  expect(await screen.findByText("5 min late")).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Station" })).toHaveTextContent("B Station");
});
