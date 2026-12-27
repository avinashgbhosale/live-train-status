import { useSyncExternalStore } from "react";

/** Chrome's own event, which is not in the DOM types. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setOffer(next: InstallPromptEvent | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}

// The browser sends this once, possibly before the page is drawn.
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  setOffer(event as InstallPromptEvent);
});
window.addEventListener("appinstalled", () => setOffer(null));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useCanInstall = () => useSyncExternalStore(subscribe, () => offer !== null);

export function install() {
  void offer?.prompt();
  setOffer(null);
}

export function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Without it the site still works, but cannot be installed or opened offline.
    });
  }
}
