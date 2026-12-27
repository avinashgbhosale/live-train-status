import { useSyncExternalStore } from "react";

/** A list kept in the browser and shared between tabs. */
export function storedList<Item>(key: string, isItem: (item: Partial<Item> | null) => boolean) {
  const listeners = new Set<() => void>();
  let known: Item[] | undefined;

  function read(): Item[] {
    if (known) return known;
    known = [];
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(stored)) known = stored.filter(isItem);
    } catch {
      // Unreadable or blocked storage is the same as an empty list.
    }
    return known;
  }

  function write(list: Item[]) {
    known = list;
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // Private browsing can refuse storage; the list then lasts until the page closes.
    }
    listeners.forEach((listener) => listener());
  }

  // Another tab changed the storage. Heard even while no list is shown, so that its items are not overwritten.
  window.addEventListener("storage", () => {
    known = undefined;
    listeners.forEach((listener) => listener());
  });

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }

  return { read, write, use: () => useSyncExternalStore(subscribe, read) };
}
