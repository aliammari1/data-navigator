"use client";

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const storagePrefix = "office-view:";

function readStoredView<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const saved = window.localStorage.getItem(`${storagePrefix}${key}`);
    if (!saved) return fallback;
    const parsed: unknown = JSON.parse(saved);
    if (
      fallback !== null &&
      typeof fallback === "object" &&
      !Array.isArray(fallback) &&
      parsed !== null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
    ) {
      return { ...fallback, ...parsed } as T;
    }
    return typeof parsed === typeof fallback ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Saves lightweight reader preferences separately for each opened file. */
export function useStoredReaderView<T>(key: string, fallback: T): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState(() => ({ key, value: readStoredView(key, fallback) }));

  useEffect(() => {
    if (state.key !== key) setState({ key, value: readStoredView(key, fallback) });
  }, [key, fallback, state.key]);

  useEffect(() => {
    if (state.key !== key || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(`${storagePrefix}${key}`, JSON.stringify(state.value));
    } catch {
      // Storage can be disabled or full. The current session still works.
    }
  }, [key, state]);

  const setValue = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    setState((previous) => ({
      ...previous,
      value: typeof next === "function" ? (next as (value: T) => T)(previous.value) : next,
    }));
  }, []);

  return [state.value, setValue];
}

/** Tracks the places visited inside one file without changing the file itself. */
export function useReaderHistory<T extends string | number>(
  key: string,
  location: T,
  onNavigate: (location: T) => void,
) {
  const [trail, setTrail] = useState(() => ({ key, items: [location], index: 0 }));
  const pendingIndex = useRef<number | null>(null);

  useEffect(() => {
    setTrail((previous) => {
      if (previous.key !== key) {
        pendingIndex.current = null;
        return { key, items: [location], index: 0 };
      }
      const pending = pendingIndex.current;
      if (pending !== null && previous.items[pending] === location) {
        pendingIndex.current = null;
        return { ...previous, index: pending };
      }
      pendingIndex.current = null;
      if (previous.items[previous.index] === location) return previous;
      const items = [...previous.items.slice(0, previous.index + 1), location];
      return { ...previous, items, index: items.length - 1 };
    });
  }, [key, location]);

  const back = useCallback(() => {
    if (trail.index === 0) return;
    pendingIndex.current = trail.index - 1;
    onNavigate(trail.items[trail.index - 1]);
  }, [onNavigate, trail]);

  const forward = useCallback(() => {
    if (trail.index >= trail.items.length - 1) return;
    pendingIndex.current = trail.index + 1;
    onNavigate(trail.items[trail.index + 1]);
  }, [onNavigate, trail]);

  return {
    back,
    forward,
    canBack: trail.index > 0,
    canForward: trail.index < trail.items.length - 1,
  };
}
