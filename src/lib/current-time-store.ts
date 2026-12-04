import { useSyncExternalStore } from "react";

let snapshot: number | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function publish() {
  snapshot = Date.now();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (interval === null) {
    snapshot = Date.now();
    interval = setInterval(publish, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && interval !== null) {
      clearInterval(interval);
      interval = null;
      snapshot = null;
    }
  };
}

function getSnapshot() { return snapshot; }
function getServerSnapshot() { return null; }

/** Shared minute-resolution clock. Time is read only from the external store, never during render. */
export function useCurrentTimestamp() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}