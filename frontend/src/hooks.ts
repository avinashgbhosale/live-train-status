import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";

export function useTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} | Live Train Status` : "Live Train Status";
  }, [title]);
}

function subscribeToConnection(listener: () => void) {
  const events = ["online", "offline"];
  events.forEach((event) => window.addEventListener(event, listener));
  return () => events.forEach((event) => window.removeEventListener(event, listener));
}

export const useOnline = () => useSyncExternalStore(subscribeToConnection, () => navigator.onLine);

export function useDebounced<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

export function useNow(interval: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}

/** Suggestions for exactly the text given: while they load, earlier ones are never offered. */
export function useSuggestions<T>(
  kind: string,
  text: string,
  minLength: number,
  search: (query: string, signal: AbortSignal) => Promise<T[]>,
) {
  const query = text.trim();
  const settled = useDebounced(query, 250);
  const longEnough = query.length >= minLength;
  const { data, error, isFetching } = useQuery({
    queryKey: ["search", kind, settled],
    queryFn: ({ signal }) => search(settled, signal),
    enabled: settled.length >= minLength,
    staleTime: 60 * 60_000,
  });
  const current = longEnough && settled === query;
  return {
    options: (current && data) || [],
    loading: longEnough && (!current || isFetching),
    error: current ? error : null,
    longEnough,
  };
}
