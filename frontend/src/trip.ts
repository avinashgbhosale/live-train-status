import type { Journey, Stop } from "./api";

/** The two stops where the user gets on and off. */
export interface Trip {
  on: Stop;
  off: Stop;
}

/** Opens the run that serves the journey, with both stations. `today` is the date in India. */
export function journeyLink({ number, from, to, start_date: start }: Journey, today: string) {
  // A run that has not started yet has no live status, so those open the train's current run.
  // That is another journey, so it leaves the stations out.
  if (!start || start > today) return `/train/${number}`;
  return `/train/${number}?${new URLSearchParams({ date: start, from: from.code, to: to.code })}`;
}

export function findTrip(stops: Stop[], from: string | null, to: string | null): Trip | null {
  const start = stops.findIndex(({ code }) => code === from);
  const off = stops.slice(start + 1).find(({ code }) => code === to);
  return start >= 0 && off ? { on: stops[start], off } : null;
}
