import { act, cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";

import { makeStatus, mockApi, renderApp } from "./testing";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("offers to install only when the browser can", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  renderApp();
  expect(screen.queryByRole("button", { name: "Install app" })).toBeNull();
  const prompt = vi.fn(async () => {});
  act(() => {
    window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt }));
  });
  await userEvent.click(screen.getByRole("button", { name: "Install app" }));
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Install app" })).toBeNull();
});

test("a train page opened offline loads once the connection is back", async () => {
  vi.stubGlobal("scrollTo", vi.fn());
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
  renderApp("/train/12951");
  expect(await screen.findByText(/Could not reach the server/)).toBeVisible();
  expect(screen.getByText(/You are offline/)).toBeVisible();
  mockApi({ "/api/trains/12951/status": makeStatus() });
  online.mockReturnValue(true);
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  expect(await screen.findByRole("heading", { name: /12951/ })).toBeVisible();
  expect(screen.queryByText(/You are offline/)).toBeNull();
});
