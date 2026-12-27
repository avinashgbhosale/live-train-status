export interface Station {
  code: string;
  name: string;
}

export interface Train {
  number: string;
  name: string;
}

/** The year a timetable started, if it is so old that its times are often wrong. */
export type OldTimetable = number | null;

export interface TrainMatch extends Train {
  source: Station;
  destination: Station;
}

export type RunState = "running" | "arrived" | "cancelled" | "not_running" | "not_started";
export type StopStatus = "departed" | "at" | "upcoming" | "skipped" | "unreported" | "planned";

export interface Stop extends Station {
  km: number;
  platform: number | null;
  halt: number | null;
  arrival: string | null;
  departure: string | null;
  actual_arrival: string | null;
  actual_departure: string | null;
  delay: number | null;
  status: StopStatus;
}

export interface Position {
  station: Station;
  kind: "at" | "departed" | "passed";
  time: string;
  ahead_km: number;
  km: number;
  point: [number, number] | null;
}

export interface TrainStatus extends TrainMatch {
  run_days: string[];
  /** When the train is next planned to leave its first station, if known. */
  next_run: string | null;
  start_date: string;
  dates: { date: string; runs: boolean }[];
  state: RunState;
  message: string | null;
  alert: string | null;
  delay: number;
  position: Position | null;
  next_stop: Stop | null;
  total_km: number | null;
  updated_at: string | null;
  stale: boolean;
  old_timetable: OldTimetable;
  stops: Stop[];
  track: [lat: number, lng: number, km: number][];
}

export interface PastRun {
  start_date: string;
  state: RunState;
  /** Minutes late by station code, only for stations the train has reached. */
  delays: Record<string, number>;
}

export interface RecentDelays {
  runs: PastRun[];
  unchecked: number;
}

export interface Journey extends Train {
  from: Station;
  to: Station;
  departs: string;
  arrives: string;
  minutes: number;
  km: number | null;
  run_days: string[];
  /** Only Sleeper, Third AC and Second AC. The source is often wrong about the others. Null if not known. */
  classes: string[] | null;
  start_date: string | null;
  /** A special train with no sign that it runs. */
  unconfirmed: boolean;
  old_timetable: OldTimetable;
}

export interface TrainsBetween {
  from: Station;
  to: Station;
  date: string;
  trains: Journey[];
}

export interface OneChangeJourney {
  trains: [Journey, Journey];
  /** Minutes between the two trains. */
  wait: number;
  minutes: number;
}

export interface OneChangeJourneys {
  from: Station;
  to: Station;
  date: string;
  journeys: OneChangeJourney[];
  /** How many timetables did not load. */
  unchecked: number;
}

export interface LiveTimes {
  state: "at" | "expected" | "planned" | "left" | "cancelled" | "diverted";
  delay: number | null;
  expected_departure: string | null;
  expected_arrival: string | null;
  platform: number | string | null;
}

export interface LiveBetween {
  date: string;
  /** By train number, only for trains due around now. */
  trains: Record<string, LiveTimes>;
  /** Trains planned yesterday that are still to come. Null if they could not be checked. */
  yesterday: (Journey & { live: LiveTimes })[] | null;
  unchecked: number;
}

/** Trains that the timetable search leaves out. */
export interface UnlistedTrains {
  date: string;
  /** With live times only for trains due around now. */
  trains: (Journey & { live: LiveTimes | null })[];
  /** Trains that may belong here but did not load. */
  unchecked: number;
  without_live: number;
  /** False if the source has no list of trains for one of the stations, so none can be found. */
  complete: boolean;
}

export interface BoardTrain extends Train {
  source: Station;
  destination: Station;
  start_date: string;
  old_timetable: OldTimetable;
  arrival: string | null;
  departure: string | null;
  expected_arrival: string | null;
  expected_departure: string | null;
  delay: number | null;
  platform: number | string | null;
  state: "at" | "expected" | "planned" | "cancelled" | "diverted";
}

export interface StationBoard {
  station: Station;
  updated_at: string;
  trains: BoardTrain[];
  /** Trains left out because their live status did not load. */
  unchecked: number;
  /** False if the source has no list of trains for this station, so some can be missing. */
  complete: boolean;
}

export interface District {
  id: string;
  name: string;
  state: string;
}

export interface DistrictOutline extends District {
  /** The edge of each part. */
  outline: [lat: number, lng: number][][];
}

export interface DistrictTrain extends TrainMatch {
  start_date: string;
  old_timetable: OldTimetable;
  /** Null if only its timetable says that it is here. */
  position: Position | null;
  delay: number | null;
  next_stop: (Station & { expected: string | null }) | null;
  updated_at: string | null;
}

export interface DistrictTrains {
  updated_at: string;
  trains: DistrictTrain[];
  /** Planned to be here now, but without a recent report. */
  unreported: DistrictTrain[];
  /** Trains whose live status did not load. */
  unchecked: number;
  /** Stations whose list of trains did not load. */
  stations_unchecked: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("Could not reach the server. Check your connection and try again.", null);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = typeof body?.detail === "string" ? body.detail : "Something went wrong. Please try again.";
    throw new ApiError(detail, response.status);
  }
  return body as T;
}

export const searchTrains = (query: string, signal?: AbortSignal) =>
  getJson<TrainMatch[]>(`/api/search?${new URLSearchParams({ q: query })}`, signal);

export const searchStations = (query: string, signal?: AbortSignal) =>
  getJson<Station[]>(`/api/stations?${new URLSearchParams({ q: query })}`, signal);

export const getStationBoard = (code: string, signal?: AbortSignal) =>
  getJson<StationBoard>(`/api/stations/${encodeURIComponent(code)}/board`, signal);

/** Trains too late for the board that are still to come. */
export const getLateTrains = (code: string, signal?: AbortSignal) =>
  getJson<StationBoard>(`/api/stations/${encodeURIComponent(code)}/late`, signal);

/** Only districts with a railway station. */
export const getDistricts = (signal?: AbortSignal) => getJson<District[]>("/api/districts", signal);

export const getDistrict = (id: string, signal?: AbortSignal) =>
  getJson<DistrictOutline>(`/api/districts/${encodeURIComponent(id)}`, signal);

export const getDistrictTrains = (id: string, signal?: AbortSignal) =>
  getJson<DistrictTrains>(`/api/districts/${encodeURIComponent(id)}/trains`, signal);

export const getTrainsBetween = (from: string, to: string, date: string, signal?: AbortSignal) =>
  getJson<TrainsBetween>(`/api/trains-between?${new URLSearchParams({ from, to, date })}`, signal);

export const getOneChange = (from: string, to: string, date: string, signal?: AbortSignal) =>
  getJson<OneChangeJourneys>(`/api/trains-between/one-change?${new URLSearchParams({ from, to, date })}`, signal);

export const getLiveBetween = (from: string, to: string, signal?: AbortSignal) =>
  getJson<LiveBetween>(`/api/trains-between/live?${new URLSearchParams({ from, to })}`, signal);

export const getUnlistedTrains = (from: string, to: string, date: string, signal?: AbortSignal) =>
  getJson<UnlistedTrains>(`/api/trains-between/unlisted?${new URLSearchParams({ from, to, date })}`, signal);

export const getRecentDelays = (number: string, signal?: AbortSignal) =>
  getJson<RecentDelays>(`/api/trains/${encodeURIComponent(number)}/delays`, signal);

export const getTrainStatus = (number: string, date: string | null, signal?: AbortSignal) =>
  getJson<TrainStatus>(
    `/api/trains/${encodeURIComponent(number)}/status${date ? `?${new URLSearchParams({ date })}` : ""}`,
    signal,
  );
