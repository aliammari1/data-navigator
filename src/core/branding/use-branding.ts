"use client";

/**
 * Branding profile state — durable in IndexedDB (Dexie), NOT localStorage.
 *
 * React state is immediate (no typing lag); persistence is debounced (300ms) so
 * keystrokes never trigger a synchronous storage write on the hot path.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_BRANDING, getActiveBranding, putActiveBranding } from "./db";
import type { BrandingProfile } from "./types";

function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const wrapped = (...args: A) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, ms);
  };
  wrapped.flush = (...args: A) => {
    if (timer) clearTimeout(timer);
    timer = null;
    fn(...args);
  };
  return wrapped;
}

export interface UseBrandingResult {
  branding: BrandingProfile;
  loaded: boolean;
  saveStatus: "ready" | "saving" | "saved" | "error";
  update: (patch: Partial<BrandingProfile>) => void;
  retrySave: () => void;
  setLogoFromFile: (file: File) => Promise<void>;
  clearLogo: () => void;
}

export function useBranding(): UseBrandingResult {
  const [branding, setBranding] = useState<BrandingProfile>(DEFAULT_BRANDING);
  const [loaded, setLoaded] = useState(false);
  const [saveStatus, setSaveStatus] = useState<UseBrandingResult["saveStatus"]>("ready");
  const mounted = useRef(true);
  const latestVersion = useRef(0);
  const writeChain = useRef<Promise<void>>(Promise.resolve());

  // Hydrate from Dexie once.
  useEffect(() => {
    let cancelled = false;
    void getActiveBranding()
      .then((profile) => {
        if (!cancelled) setBranding(profile);
      })
      .catch(() => {
        if (!cancelled) setSaveStatus("error");
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced async persist (IndexedDB). Stable across renders.
  const persist = useMemo(
    () =>
      debounce((profile: BrandingProfile) => {
        void putActiveBranding(profile)
          .then(() => {
            if (mounted.current) setSaveStatus("saved");
          })
          .catch(() => {
            if (mounted.current) setSaveStatus("error");
          });
      }, 300),
    [],
  );

  // Flush any pending write on unmount so nothing is lost.
  const persistRef = useRef(persist);
  persistRef.current = persist;
  useEffect(() => () => persistRef.current.flush(branding), [branding]);

  const update = useCallback(
    (patch: Partial<BrandingProfile>) => {
      setBranding((prev) => {
        const next = { ...prev, ...patch, id: DEFAULT_BRANDING.id };
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const retrySave = useCallback(() => {
    setSaveStatus("saving");
    persist(branding);
  }, [branding, persist]);

  const setLogoFromFile = useCallback(
    async (file: File) => {
      const buf = await file.arrayBuffer();
      update({ logoBytes: buf, logoMime: file.type || "image/png", logoName: file.name });
    },
    [update],
  );

  const clearLogo = useCallback(() => {
    update({ logoBytes: undefined, logoMime: undefined, logoName: undefined });
  }, [update]);

  return { branding, loaded, saveStatus, update, retrySave, setLogoFromFile, clearLogo };
}
