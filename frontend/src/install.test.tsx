import { act, cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";

import { renderApp } from "./testing";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
