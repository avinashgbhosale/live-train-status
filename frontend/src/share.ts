import type { TrainStatus } from "./api";
import { clock, dateLabel, dayAndClock, oldTimetable, summary } from "./format";

/** The message is read later than it is sent, so it says when the train last reported. */
function shareText(status: TrainStatus, now: number) {
  const { state, stale, updated_at: reported, next_stop: next } = status;
  const lines = [`${status.number} ${status.name}, run of ${dateLabel(status.start_date)}`, summary(status)];
  if (state === "running") {
    if (reported) lines[1] += ` (reported at ${dayAndClock(reported, now)})`;
    const expected = next && (next.actual_arrival ?? next.arrival);
    if (expected && !stale) lines.push(`Next stop ${next.name}, expected ${clock(expected)}`);
  }
  if (status.old_timetable) lines.push(oldTimetable(status.old_timetable));
  return lines.join("\n");
}

/** The start date keeps the link on this run after the train's next one begins. */
export const shareLink = ({ number, start_date }: TrainStatus) =>
  `${window.location.origin}/train/${number}?date=${start_date}`;

/** Opens the device's share menu, or copies the message where there is none. */
export async function share(status: TrainStatus): Promise<"shared" | "copied" | "failed"> {
  const text = shareText(status, Date.now());
  const url = shareLink(status);
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ text, url });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "shared";
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return "copied";
  } catch {
    return "failed";
  }
}
