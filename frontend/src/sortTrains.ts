import type { Journey, LiveTimes } from "./api";

export const SORTS = { departure: "Departure", arrival: "Arrival", time: "Travel time" };

export type Sort = keyof typeof SORTS;

export interface Row {
  journey: Journey;
  live?: LiveTimes;
}

/** Rows arrive in order of departure. Trains that will not make the journey go last in the other orders. */
export function sortRows(rows: Row[], sort: Sort): Row[] {
  if (sort === "departure") return rows;
  const off = ({ live }: Row) => Number(live?.state === "cancelled" || live?.state === "diverted");
  const arrival = ({ journey, live }: Row) => Date.parse(live?.expected_arrival ?? journey.arrives);
  const compare =
    sort === "arrival"
      ? (a: Row, b: Row) => arrival(a) - arrival(b)
      : (a: Row, b: Row) => a.journey.minutes - b.journey.minutes;
  return [...rows].sort((a, b) => off(a) - off(b) || compare(a, b));
}
