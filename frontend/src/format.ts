import type { Position, Stop, TrainStatus } from "./api";

/** Times arrive as IST strings, so slicing keeps them in IST wherever the viewer is. */
export const clock = (iso: string | null) => (iso ? iso.slice(11, 16) : "");

export const dateLabel = (isoDate: string) =>
  new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const IST_OFFSET = 5.5 * 60 * 60_000;

/** The date and time now in India, in the same shape as the API's times. */
export const istNow = (now: number) => new Date(now + IST_OFFSET).toISOString().slice(0, 16);

/** A time, with its day unless that is today in India. */
export const dayAndClock = (iso: string, now: number) =>
  iso.slice(0, 10) === istNow(now).slice(0, 10) ? clock(iso) : `${clock(iso)} on ${dateLabel(iso)}`;

export function addDays(isoDate: string, days: number) {
  const day = new Date(`${isoDate}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export const runDays = (days: string[]) =>
  days.length === 7 ? "Daily" : days.map((day) => day[0] + day.slice(1).toLowerCase()).join(", ");

export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function delayLabel(minutes: number) {
  if (minutes > 0) return `${duration(minutes)} late`;
  if (minutes < 0) return `${duration(-minutes)} early`;
  return "On time";
}

export const minutesSince = (iso: string, now: number) =>
  Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));

export const positionLabel = ({ kind, station }: Position) =>
  `${{ at: "At", departed: "Left", passed: "Passed" }[kind]} ${station.name}`;

export function headline({ state, position, stops }: TrainStatus) {
  if (state === "running" && position) return positionLabel(position);
  if (state === "arrived" && position) return `Reached ${position.station.name}`;
  if (state === "cancelled") return "Cancelled";
  if (state === "not_running") return "Does not run on this day";
  const departure = stops[0]?.departure;
  return departure ? `Starts at ${clock(departure)}` : "Not started yet";
}

export function summary(status: TrainStatus) {
  const { state, stale, delay, position } = status;
  if (state === "running" && stale) return `${headline(status)}, no recent report`;
  if ((state === "running" || state === "arrived") && position) return `${headline(status)}, ${delayLabel(delay).toLowerCase()}`;
  const next = state === "not_running" && nextRun(status, Date.now());
  return next ? `${headline(status)}, next due to leave at ${next}` : headline(status);
}

/** Left out for daily trains, for the run already shown, and once a page left open has outlived it. */
export function nextRun({ run_days: days, next_run: next, start_date: shown }: TrainStatus, now: number) {
  if (!next || days.length === 7 || next.startsWith(shown) || Date.parse(next) <= now) return null;
  return dayAndClock(next, now);
}

export function detail(status: TrainStatus) {
  const { state, position } = status;
  if (state === "running" && position) {
    const ahead = position.ahead_km > 0 ? `, now about ${position.ahead_km} km further on` : "";
    return `${position.kind === "at" ? "Arrived at" : "at"} ${position.time}${ahead}`;
  }
  if (state === "arrived" && position) return `at ${position.time}`;
  if (state === "cancelled") return status.message;
  return `from ${status.source.name}, ${dateLabel(status.start_date)}`;
}

export function stopNote(stop: Stop) {
  if (stop.status === "skipped") return "Not served, train diverted";
  if (stop.status === "unreported") return "No report";
  return stop.delay === null ? null : delayLabel(stop.delay);
}

export const oldTimetable = (year: number) => `Old timetable from ${year}. Times and delay can be wrong.`;
