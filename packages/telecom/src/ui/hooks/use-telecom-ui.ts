"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import { onBroadcast } from "../../domain/broadcast-sync";
import { normalizeColumnMapping } from "../../domain/session-store";
import { withSpecStatusMappings } from "../../domain/status-mapping";
import type * as Types from "../../domain/types";
import { telecomCollabHost } from "../host-shell-ports";
import { getTelecomSession, useTelecomSession } from "./use-telecom-session";

function sameMapping(a: Types.ColumnMapping, b: Types.ColumnMapping): boolean {
  const aKeys = Object.keys(a) as (keyof Types.ColumnMapping)[];
  const bKeys = Object.keys(b) as (keyof Types.ColumnMapping)[];
  return aKeys.length === bKeys.length && aKeys.every((key) => a[key] === b[key]);
}

export interface UseTelecomUIReturn {
  mounted: boolean;
  showMapper: boolean;
  setShowMapper: (v: boolean) => void;
  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
  installPrompt: Event | null;
  setInstallPrompt: (v: Event | null) => void;
  mapping: Types.ColumnMapping;
  setMapping: React.Dispatch<React.SetStateAction<Types.ColumnMapping>>;
  statusMapping: Types.StatusMapping[];
  setStatusMapping: React.Dispatch<React.SetStateAction<Types.StatusMapping[]>>;
}

interface UseTelecomUIParams {
  defaultMapping: Types.ColumnMapping;
  fileNameRef: React.RefObject<string>;
}

export function useTelecomUI({
  defaultMapping,
  fileNameRef,
}: UseTelecomUIParams): UseTelecomUIReturn {
  const [mounted, setMounted] = useState(false);
  const [showMapper, setShowMapper] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null);

  // The persisted session store is the single source of truth for both values:
  // there is no second copy in localStorage to drift from it.
  const mapping = useTelecomSession(
    (s) => s.columnMapping ?? normalizeColumnMapping(defaultMapping),
  );
  // The spec classifies its own codes; the session only adds codes outside the spec.
  const sessionStatusMapping = useTelecomSession((s) => s.statusMapping);
  const spec = useTelecomSpecStore((s) => s.spec);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the spec refills the live spec mappings
  const statusMapping = useMemo(
    () => withSpecStatusMappings(sessionStatusMapping),
    [sessionStatusMapping, spec],
  );

  const setMapping: React.Dispatch<React.SetStateAction<Types.ColumnMapping>> = useCallback(
    (value) => {
      const store = getTelecomSession();
      const prev = store.columnMapping;
      const next = normalizeColumnMapping(typeof value === "function" ? value(prev) : value);
      if (sameMapping(prev, next)) return;
      store.setColumnMapping(next);
    },
    [],
  );

  const setStatusMapping: React.Dispatch<React.SetStateAction<Types.StatusMapping[]>> = useCallback(
    (value) => {
      const store = getTelecomSession();
      const prev = withSpecStatusMappings(store.statusMapping);
      const next = typeof value === "function" ? value(prev) : value;
      const specCodes = new Set(withSpecStatusMappings([]).map((mapping) => mapping.rawCode));
      store.setStatusMapping(next.filter((mapping) => !specCodes.has(mapping.rawCode)));
    },
    [],
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  // F2 — PWA install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    globalThis.window.addEventListener("beforeinstallprompt", handler);
    return () => globalThis.window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  // F10 — BroadcastChannel: listen for cross-tab file-loaded events
  useEffect(() => {
    const unsub = onBroadcast((msg) => {
      if (msg.type === "FILE_LOADED" && msg.fileName !== fileNameRef.current) {
        import("sonner").then(({ toast }) =>
          toast(`Fichier chargé dans un autre onglet: ${msg.fileName}`, {
            description: "Rechargez la page pour synchroniser.",
          }),
        );
      }
    });
    return unsub;
  }, [fileNameRef]);

  // F4 — Yjs cross-tab CRDT sync (filter + mapping)
  // biome-ignore lint/correctness/useExhaustiveDependencies: subscribe to the singleton Yjs maps once
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    telecomCollabHost
      .get()
      .loadCollabSync()
      .then(({ startCollabSync: start, sharedMapping: yMapping }) => {
        cleanup = start();

        const mappingObs = () => {
          setMapping((prev) => {
            const next = { ...prev };
            for (const key of Object.keys(prev) as (keyof Types.ColumnMapping)[]) {
              const v = yMapping.get(key);
              if (v !== undefined) (next as Record<string, string>)[key] = v;
            }
            return normalizeColumnMapping(next);
          });
        };
        yMapping.observe(mappingObs);

        const originalCleanup = cleanup;
        cleanup = () => {
          originalCleanup?.();
          yMapping.unobserve(mappingObs);
        };
      });
    return () => cleanup?.();
  }, []);

  // F19 — ⌘K / Ctrl+K keyboard shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  return {
    mounted,
    showMapper,
    setShowMapper,
    commandOpen,
    setCommandOpen,
    installPrompt,
    setInstallPrompt,
    mapping,
    setMapping,
    statusMapping,
    setStatusMapping,
  };
}
