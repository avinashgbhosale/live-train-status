import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { makeStatus, mockApi, renderApp } from "./testing";

const MATCHES = ["26101", "26102"].map((number) => ({
  number,
  name: `Pune Express ${number}`,
  source: { code: "NGP", name: "Nagpur" },
  destination: { code: "PUNE", name: "Pune Jn" },
}));

const address = () => screen.getByTestId("address").textContent;
const searchBox = () => screen.getByRole("combobox", { name: "Train number or name" });

beforeEach(() => {
  // Newer browsers return a promise here, which React must not mistake for an effect's cleanup.
  vi.stubGlobal("scrollTo", vi.fn(async () => {}));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("opens the train chosen with the keyboard", async () => {
  mockApi({ "/api/search": MATCHES, "/api/trains": makeStatus() });
  renderApp();
  await userEvent.type(searchBox(), "pune");
  await screen.findByRole("option", { name: /26102/ });
  await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
  expect(address()).toBe("/train/26102");
});

test("a number typed after highlighting a suggestion wins over the suggestion", async () => {
  mockApi({ "/api/search": MATCHES, "/api/trains": makeStatus() });
  renderApp();
  await userEvent.type(searchBox(), "pune");
  await screen.findByRole("option", { name: /26102/ });
  await userEvent.keyboard("{ArrowDown}{ArrowDown}");
  await userEvent.clear(searchBox());
  await userEvent.type(searchBox(), "12951{Enter}");
  expect(address()).toBe("/train/12951");
});

test("suggests trains for pasted text", async () => {
  mockApi({ "/api/search": MATCHES });
  renderApp();
  await userEvent.click(searchBox());
  await userEvent.paste("pune");
  expect(await screen.findAllByRole("option")).toHaveLength(2);
});

test("clears the search box", async () => {
  mockApi({ "/api/search": MATCHES });
  renderApp();
  expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  await userEvent.type(searchBox(), "pune");
  await screen.findByRole("option", { name: /26102/ });
  await userEvent.click(screen.getByRole("button", { name: "Clear" }));
  expect(searchBox()).toHaveValue("");
  expect(searchBox()).toHaveFocus();
  expect(screen.queryByRole("option")).toBeNull();
  expect(address()).toBe("/");
});

test("explains searches that are too short or match nothing", async () => {
  mockApi({ "/api/search": [] });
  renderApp();
  await userEvent.type(searchBox(), "zz{Enter}");
  expect(await screen.findByText("Type at least 3 letters or digits.")).toBeVisible();
  await userEvent.type(searchBox(), "zz");
  expect(await screen.findByText(/No trains match/)).toBeVisible();
  expect(address()).toBe("/");
});

test("shows where a running train is", async () => {
  mockApi({ "/api/trains/12951/status": makeStatus() });
  renderApp("/train/12951");
  expect(await screen.findByText("Passed Kapren")).toBeVisible();
  expect(screen.getByText("1 h 15 min late")).toBeVisible();
  expect(screen.getByText("Train is near Kapren")).toBeVisible();
  expect(screen.getByText("420 of 500 km")).toBeVisible();
  expect(document.title).toBe("12951 Passed Kapren | Live Train Status");
  expect(document.body.textContent).not.toMatch(/null|undefined|NaN/);
});

test("reveals earlier stations", async () => {
  mockApi({ "/api/trains": makeStatus() });
  renderApp("/train/12951");
  await userEvent.click(await screen.findByRole("button", { name: "Show 3 earlier stations" }));
  expect(screen.getByText(/Not served, train diverted/)).toBeVisible();
});

test("opens another day's run", async () => {
  const api = mockApi({ "/api/trains": makeStatus() });
  renderApp("/train/12951");
  const dates = within(await screen.findByRole("navigation", { name: "Start date" }));
  expect(dates.getByRole("button", { name: "Today" })).toBeDisabled();
  await userEvent.click(dates.getByRole("button", { name: /25/ }));
  expect(address()).toBe("/train/12951?date=2026-12-25");
  await waitFor(() => expect(api.mock.lastCall?.[0]).toBe("/api/trains/12951/status?date=2026-12-25"));
});

test("an unknown train leads back to the start page", async () => {
  mockApi({});
  renderApp("/train/99999");
  expect(await screen.findByRole("alert")).toHaveTextContent("not found");
  expect(screen.getByRole("heading", { name: "Where is my train?" })).toBeVisible();
  expect(document.title).toBe("Live Train Status");
});

test("saves and removes a train", async () => {
  mockApi({ "/api/trains": makeStatus() });
  renderApp("/train/12951");
  await userEvent.click(await screen.findByRole("button", { name: "Save" }));
  await userEvent.click(screen.getByRole("link", { name: "Live Train Status" }));
  expect(screen.getByRole("heading", { name: "Saved trains" })).toBeVisible();
  expect(JSON.parse(localStorage.getItem("saved-trains") ?? "")).toEqual([
    { number: "12951", name: "Rajdhani Express" },
  ]);
  await userEvent.click(screen.getByRole("link", { name: /12951 ?Rajdhani Express/ }));
  await userEvent.click(await screen.findByRole("button", { name: "Saved" }));
  expect(screen.getByRole("button", { name: "Save" })).toBeVisible();
});
