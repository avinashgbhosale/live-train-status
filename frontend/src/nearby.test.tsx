import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";

import { distanceLabel, nearest, type Place } from "./nearby";
import places from "./stations.json";
import { renderApp } from "./testing";

type Locate = Geolocation["getCurrentPosition"];

function stubLocation(getCurrentPosition: Locate) {
  Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
}
const at = (latitude: number, longitude: number): Locate => (found) =>
  found({ coords: { latitude, longitude } } as GeolocationPosition);
const failWith = (code: number): Locate => (_, failed) =>
  failed?.({ code, PERMISSION_DENIED: 1 } as GeolocationPositionError);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "geolocation");
});

async function press() {
  renderApp("/");
  await userEvent.click(screen.getByRole("button", { name: "Stations near me" }));
}

test("stations are listed from the nearest, with links to their boards", async () => {
  stubLocation(at(18.5289, 73.8744));
  await press();
  const list = await screen.findByRole("list", { name: /Nearest stations/ }, { timeout: 5000 });
  const links = within(list).getAllByRole("link");
  expect(links).toHaveLength(6);
  expect(links[0]).toHaveTextContent("Pune Junction (PUNE), under 1 km");
  expect(links[0]).toHaveAttribute("href", "/station/PUNE");
});

test("a blocked location and a failed one say what to do", async () => {
  stubLocation(failWith(1));
  await press();
  expect(await screen.findByText(/Location is blocked/)).toBeVisible();
  stubLocation(failWith(3));
  await userEvent.click(screen.getByRole("button", { name: "Stations near me" }));
  expect(await screen.findByText(/could not be found/)).toBeVisible();
  expect(screen.queryByText(/Location is blocked/)).toBeNull();
});

test("a browser without location says so", async () => {
  await press();
  expect(await screen.findByText("This browser cannot give your location.")).toBeVisible();
});

test("distances follow the curve of the earth", () => {
  const [mumbai] = nearest([["CSMT", "Mumbai CSMT", 18.9398, 72.8354]] as Place[], 28.6424, 77.2197);
  expect(mumbai.km).toBeGreaterThan(1150);
  expect(mumbai.km).toBeLessThan(1170);
  expect(distanceLabel(0.4)).toBe("under 1 km");
  expect(distanceLabel(12.6)).toBe("13 km");
});

test("the list has current codes and no signal cabins", () => {
  const list = places as Place[];
  const codes = new Set(list.map(([code]) => code));
  expect(["CSMT", "PRYJ", "VGLJ", "KLBG"].every((code) => codes.has(code))).toBe(true);
  expect(codes.has("JHS")).toBe(false);
  expect(list.filter(([, name]) => /cabin/i.test(name))).toEqual([]);
});
