import { ThemeProvider } from "@mui/material/styles";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { vi } from "vitest";

import type { Stop, TrainStatus } from "./api";
import { App } from "./App";
import { theme } from "./theme";

function Address() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="address">{pathname + search}</output>
      <button onClick={() => navigate(-1)}>Browser back</button>
    </>
  );
}

export function renderApp(address = "/") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider theme={theme}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[address]}>
          <App />
          <Address />
        </MemoryRouter>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

/** Answers each request with the first reply whose key the address starts with. */
export function mockApi(replies: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) => {
    const key = Object.keys(replies).find((start) => url.startsWith(start));
    const body = key ? replies[key] : { detail: "Train was not found or no longer runs." };
    return new Response(JSON.stringify(body), { status: key ? 200 : 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const makeStop = (code: string, km: number, changes: Partial<Stop> = {}): Stop => ({
  code,
  name: `${code} Station`,
  km,
  platform: 1,
  halt: 2,
  arrival: "2026-12-26T18:00+05:30",
  departure: "2026-12-26T18:02+05:30",
  actual_arrival: "2026-12-26T18:10+05:30",
  actual_departure: "2026-12-26T18:12+05:30",
  delay: 10,
  status: "departed",
  ...changes,
});

export const makeStatus = (changes: Partial<TrainStatus> = {}): TrainStatus => ({
  number: "12951",
  name: "Rajdhani Express",
  source: { code: "A", name: "A Station" },
  destination: { code: "F", name: "F Station" },
  run_days: ["MON", "SAT"],
  next_run: null,
  start_date: "2026-12-26",
  dates: [
    { date: "2026-12-27", runs: false },
    { date: "2026-12-26", runs: true },
    { date: "2026-12-25", runs: true },
  ],
  state: "running",
  message: null,
  alert: null,
  delay: 75,
  position: { station: { code: "X", name: "Kapren" }, kind: "passed", time: "04:00", ahead_km: 9, km: 420, point: null },
  next_stop: makeStop("F", 500, { status: "upcoming", delay: 0, actual_arrival: "2026-12-27T08:32+05:30" }),
  total_km: 500,
  updated_at: new Date().toISOString(),
  stale: false,
  old_timetable: null,
  stops: [
    makeStop("A", 0, { arrival: null }),
    makeStop("B", 100),
    makeStop("C", 200, { status: "skipped" }),
    makeStop("D", 300),
    makeStop("E", 400),
    makeStop("F", 500, { status: "upcoming", departure: null }),
  ],
  track: [],
  ...changes,
});
