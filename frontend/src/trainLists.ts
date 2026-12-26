import { useSyncExternalStore } from "react";

import type { Train } from "./api";

type ListName = "saved" | "recent";
const KEYS: Record<ListName, string> = { saved: "saved-trains", recent: "recent-trains" };
const MAX_RECENT = 6;

const listeners = new Set<() => void>();
const cache = new Map<ListName, Train[]>();

function read(name: ListName): Train[] {
  const known = cache.get(name);
  if (known) return known;
  let list: Train[] = [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEYS[name]) ?? "[]");
    if (Array.isArray(stored)) list = stored.filter((train) => typeof train?.number === "string");
  } catch {
    // Unreadable or blocked storage is the same as an empty list.
  }
  cache.set(name, list);
  return list;
}

function write(name: ListName, list: Train[]) {
  cache.set(name, list);
  try {
    localStorage.setItem(KEYS[name], JSON.stringify(list));
  } catch {
    // Private browsing can refuse storage; the list then lasts until the page closes.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  const onStorage = () => {
    cache.clear();
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const useTrainList = (name: ListName) => useSyncExternalStore(subscribe, () => read(name));

const without = (list: Train[], number: string) => list.filter((train) => train.number !== number);

export function toggleSaved({ number, name }: Train) {
  const saved = read("saved");
  const others = without(saved, number);
  write("saved", others.length < saved.length ? others : [{ number, name }, ...others]);
}

export function rememberTrain({ number, name }: Train) {
  write("recent", [{ number, name }, ...without(read("recent"), number)].slice(0, MAX_RECENT));
}
