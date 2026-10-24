"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useAsyncPeriodQuery<T>(
  enabled: boolean,
  loader: () => Promise<T>,
  deps: readonly unknown[],
  initial: T,
): { data: T; loading: boolean; error: string | null; refresh: () => void } {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const initialRef = useRef(initial);
  initialRef.current = initial;

  // biome-ignore lint/correctness/useExhaustiveDependencies: caller controls invalidation via deps + manual refresh tick
  useEffect(() => {
    if (!enabled) {
      setData(initialRef.current);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    const load = loaderRef.current;
    setData(initialRef.current);
    setLoading(true);
    setError(null);
    Promise.resolve()
      .then(load)
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch(() => {
        if (!cancelled) setError("Impossible de charger les données de cette période.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, tick, ...deps]);

  return { data, loading, error, refresh };
}
