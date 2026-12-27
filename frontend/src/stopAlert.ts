import { useSyncExternalStore } from "react";

import type { Stop, Train, TrainStatus } from "./api";
import { clock, duration } from "./format";

export interface StopAlert {
  /** When it was set, which tells apart two alerts for the same stop. */
  id: number;
  train: Train;
  /** The day the run left its first station. */
  date: string;
  station: { code: string; name: string };
  minutes: number;
  /** What happened, once the alert has gone off. It then stays until dismissed. */
  message?: string;
}

const KEY = "stop-alert";
const listeners = new Set<() => void>();
let cached: StopAlert | null | undefined;

function read(): StopAlert | null {
  if (cached !== undefined) return cached;
  cached = null;
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (stored?.train?.number && stored.date && stored.station?.code && stored.minutes) cached = stored as StopAlert;
  } catch {
    // Unreadable or blocked storage is the same as no alert.
  }
  return cached;
}

export function saveAlert(alert: StopAlert | null) {
  cached = alert;
  try {
    if (alert) localStorage.setItem(KEY, JSON.stringify(alert));
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing can refuse storage; the alert then lasts until the page closes.
  }
  listeners.forEach((listener) => listener());
}

export const setNewAlert = (alert: Omit<StopAlert, "id">) => saveAlert({ ...alert, id: Date.now() });

function subscribe(listener: () => void) {
  const onStorage = () => {
    cached = undefined;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const useStopAlert = () => useSyncExternalStore(subscribe, read);

export const expectedAt = (stop: Stop) => stop.actual_arrival ?? stop.arrival;

/** What to tell the user now, or nothing while the train is still too far away. */
export function checkAlert({ station, minutes }: StopAlert, status: TrainStatus, now: number): string | null {
  const { number, state } = status;
  if (state === "cancelled") return `${number} is cancelled.`;
  if (state === "not_running") return `${number} does not run on this day.`;
  const stop = status.stops.find(({ code }) => code === station.code);
  if (!stop || stop.status === "skipped") return `${number} is diverted and will not call at ${station.name}.`;
  if (stop.status === "at") return `${number} is at ${station.name}.`;
  if (state === "arrived" || stop.status === "departed" || stop.status === "unreported") {
    return `${number} has already reached ${station.name}.`;
  }
  const expected = expectedAt(stop);
  if (!expected) return null;
  const left = Math.ceil((Date.parse(expected) - now) / 60_000);
  if (left > minutes) return null;
  const old = status.stale ? " The last report is old, so check with the station." : "";
  if (left <= 0) return `${number} was expected at ${station.name} at ${clock(expected)}.${old}`;
  return `${number} is expected at ${station.name} in ${duration(left)}, at ${clock(expected)}.${old}`;
}

let audio: AudioContext | undefined;

/** Browsers allow sound only after a click or key press on the page, so call this from one. */
export function unlockSound() {
  try {
    if (!audio) {
      audio = new AudioContext();
      audio.onstatechange = () => listeners.forEach((listener) => listener());
    }
    void audio.resume();
  } catch {
    // No sound here; the message on the page still shows.
  }
}

export function askToNotify() {
  if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
}

/** True where the browser has no sound at all, as there is then nothing to unlock. */
const soundReady = () => !("AudioContext" in window) || audio?.state === "running";

export const useSoundReady = () => useSyncExternalStore(subscribe, soundReady);

function beep() {
  if (!audio) return;
  for (const start of [0, 0.5, 1]) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 880;
    volume.gain.value = 0.3;
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + start);
    tone.stop(audio.currentTime + start + 0.3);
  }
}

function notify(body: string, tag: string, url: string) {
  navigator.vibrate?.([300, 200, 300, 200, 300]);
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const title = "Live Train Status";
  const options = { body, tag, data: { url }, icon: "/icon-192.png" };
  const fromPage = () => {
    try {
      new Notification(title, options);
    } catch {
      // Android allows it only from a service worker.
    }
  };
  if (!("serviceWorker" in navigator)) return fromPage();
  navigator.serviceWorker
    .getRegistration()
    .then((worker) => (worker ? worker.showNotification(title, options) : fromPage()))
    .catch(fromPage);
}

const CLAIM_MS = 3000;

/** Runs in one tab only: the first holds a lock until the others have tried. */
function inOneTab(name: string, run: () => void) {
  // Browsers offer locks only on https and localhost. Two sounds are better than none.
  if (!("locks" in navigator)) return run();
  void navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    run();
    await new Promise((resolve) => setTimeout(resolve, CLAIM_MS));
  });
}

/** Every open tab calls this as the alert goes off. Only tabs that can sound compete for the sound. */
export function signal({ id, train, date }: StopAlert, message: string) {
  const name = `${KEY} ${id}`;
  if (audio?.state === "running") inOneTab(`${name} sound`, beep);
  inOneTab(`${name} notice`, () => notify(message, name, `/train/${train.number}?date=${date}`));
}
