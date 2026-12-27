import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { TrainStatus } from "./api";
import { makeStatus, mockApi, renderApp } from "./testing";

const LINK = `${window.location.origin}/train/12951?date=2026-12-26`;
const RUNNING = [
  "12951 Rajdhani Express, run of Sat, 26 Dec",
  "Passed Kapren, 1 h 15 min late (reported at 23:50 on Sat, 26 Dec)",
  "Next stop F Station, expected 08:32",
].join("\n");

beforeEach(() => vi.stubGlobal("scrollTo", vi.fn()));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "share");
});

async function pressShare(changes: Partial<TrainStatus> = {}, share?: () => Promise<void>) {
  const user = userEvent.setup();
  if (share) Object.defineProperty(navigator, "share", { value: share, configurable: true });
  const copy = vi.spyOn(navigator.clipboard, "writeText");
  mockApi({ "/api/trains": makeStatus({ updated_at: "2026-12-26T23:50:00+05:30", ...changes }) });
  renderApp("/train/12951");
  await user.click(await screen.findByRole("button", { name: "Share" }));
  return copy;
}

test("shares the status with a link to the same run", async () => {
  const share = vi.fn(async () => {});
  const copy = await pressShare({}, share);
  expect(share).toHaveBeenCalledWith({ text: RUNNING, url: LINK });
  expect(copy).not.toHaveBeenCalled();
});

test("closing the share menu does not copy anything", async () => {
  const share = vi.fn(async () => Promise.reject(new DOMException("closed", "AbortError")));
  const copy = await pressShare({}, share);
  await waitFor(() => expect(share).toHaveBeenCalled());
  expect(copy).not.toHaveBeenCalled();
  expect(screen.queryByText(/copied/)).toBeNull();
});

test("copies the status where there is no share menu", async () => {
  const copy = await pressShare();
  expect(await screen.findByText("Status and link copied")).toBeVisible();
  expect(copy).toHaveBeenCalledWith(`${RUNNING}\n${LINK}`);
});

test("an old report is shared without an expected time", async () => {
  const copy = await pressShare({ stale: true });
  const text = copy.mock.calls[0]?.[0];
  expect(text).toContain("Passed Kapren, no recent report (reported at 23:50 on Sat, 26 Dec)");
  expect(text).not.toContain("Next stop");
});

test("an old timetable is mentioned when shared", async () => {
  const copy = await pressShare({ old_timetable: 2018 });
  expect(copy.mock.calls[0]?.[0]).toContain("Old timetable from 2018. Times and delay can be wrong.");
});

test("shows the link when it cannot be copied", async () => {
  const user = userEvent.setup();
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("blocked"));
  mockApi({ "/api/trains": makeStatus() });
  renderApp("/train/12951");
  await user.click(await screen.findByRole("button", { name: "Share" }));
  expect(await screen.findByText(`Could not copy. The link is ${LINK}`)).toBeVisible();
});
