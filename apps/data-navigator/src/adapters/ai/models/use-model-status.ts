/**
 * Offline-model preflight + download state (renderer side).
 */

import {
  MODEL_MANIFEST,
  type ModelCapabilities,
  type ModelLane,
  type ModelManifestEntry,
  primaryForLane,
} from "@dn/ai-engine";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isDesktop } from "@/adapters/desktop/desktop-fs";
import { setRuntimeMode } from "@/adapters/runtime-mode";

// ─── Presence probing ──────────────────────────────────────────────────────────

type ModelPresenceState = "present" | "missing" | "unknown";

export interface ModelStatusRecord {
  key: string;
  lane: ModelLane;
  label: string;
  family: string;
  sizeLabel: string;
  downloadMb: number;
  optional: boolean;
  capabilities: ModelCapabilities;
  capabilityNote?: string;
  state: ModelPresenceState;
  sizeBytes?: number;
  source: "userData" | "none";
  downloadable: boolean;
}

function bridgeLlama() {
  if (typeof window === "undefined") return null;
  return window.desktopLlama ?? null;
}

function bridgeModels() {
  if (typeof window === "undefined") return null;
  return window.desktopModels ?? null;
}

async function isAppLocked(): Promise<boolean> {
  if (typeof window === "undefined" || !window.desktopAuth?.isLocked) return false;
  try {
    return await window.desktopAuth.isLocked();
  } catch {
    return false;
  }
}

function hasLockBridge(): boolean {
  return typeof window !== "undefined" && typeof window.desktopAuth?.isLocked === "function";
}

/** Probe the GGUF lane via the host desktop bridges. */
async function probeGguf(entry: ModelManifestEntry): Promise<{
  state: ModelPresenceState;
  source: ModelStatusRecord["source"];
  sizeBytes?: number;
}> {
  if (hasLockBridge() && (await isAppLocked())) {
    return { state: "unknown", source: "none" };
  }

  const models = bridgeModels();
  if (models) {
    try {
      const presence = await models.listPresence();
      const match = presence.find((p) => p.key === entry.key || p.file === entry.ggufFile);
      if (match) {
        return {
          state: match.present ? "present" : "missing",
          source: "userData",
          sizeBytes: match.sizeBytes,
        };
      }
    } catch {
      // fall through to llama bridge
    }
  }

  const llama = bridgeLlama();
  if (llama) {
    try {
      const list = await llama.listModels();
      const match = list.find((m) => m.id === entry.ggufFile);
      if (match) {
        return { state: match.present ? "present" : "missing", source: "userData" };
      }
    } catch {
      // ignore
    }
  }

  return { state: "unknown", source: "none" };
}

async function probeEntry(entry: ModelManifestEntry): Promise<ModelStatusRecord> {
  const { state, source, sizeBytes } = await probeGguf(entry);
  return {
    key: entry.key,
    lane: entry.lane,
    label: entry.label,
    family: entry.family,
    sizeLabel: entry.sizeLabel,
    downloadMb: entry.downloadMb,
    optional: entry.optional,
    capabilities: entry.capabilities,
    capabilityNote: entry.capabilityNote,
    state,
    source,
    sizeBytes,
    downloadable: isDesktop() && !!bridgeModels(),
  };
}

// ─── Imperative guard (call before generation) ──────────────────────────────────

export interface ModelReadiness {
  ready: boolean;
  /** Non-optional models that are missing — block the feature. */
  missing: ModelStatusRecord[];
  records: ModelStatusRecord[];
}

/**
 * Preflight guard AI features call before generating. Resolves with whether the
 * required (non-optional) models for the requested lanes are present.
 */
export async function ensureModelsReady(
  lanes: ModelLane[] = ["llm", "embed"],
): Promise<ModelReadiness> {
  const wanted = MODEL_MANIFEST.filter((m) => lanes.includes(m.lane));
  const records = await Promise.all(wanted.map(probeEntry));
  const missing = records.filter((r) => !r.optional && r.state !== "present");
  return { ready: missing.length === 0, missing, records };
}

/**
 * Lighter guard used by the llamacpp lane: is the primary GGUF present?
 */
export async function isPrimaryLlmReady(): Promise<boolean> {
  if (!isDesktop()) return false;
  const entry = primaryForLane("llm");
  const { state } = await probeGguf(entry);
  return state === "present";
}

// ─── React hook ─────────────────────────────────────────────────────────────────

export interface DownloadState {
  /** 0–100, or -1 when total is unknown. */
  percent: number;
  receivedBytes: number;
  totalBytes: number;
  active: boolean;
  error: string | null;
}

export interface UseModelStatus {
  records: ModelStatusRecord[];
  loading: boolean;
  ready: boolean;
  /** Per-model-key download progress. */
  downloads: Record<string, DownloadState>;
  refresh: () => Promise<void>;
  /** Start an in-app download of a GGUF model (desktop only). */
  download: (key: string) => Promise<void>;
  /** Cancel an in-flight download for the given key. */
  cancel: (key: string) => Promise<void>;
}

const EMPTY_DOWNLOAD: DownloadState = {
  percent: 0,
  receivedBytes: 0,
  totalBytes: 0,
  active: false,
  error: null,
};

let sharedDownloads: Record<string, DownloadState> = {};
const downloadSubscribers = new Set<(state: Record<string, DownloadState>) => void>();
const presenceSubscribers = new Set<() => Promise<void>>();
const activeDownloads = new Map<string, { requestId: string; unsubscribe: () => void }>();
let nextRequestId = 0;

/**
 * Build the download request id sent to the Rust `models_download` command.
 * The Rust side accepts only `[A-Za-z0-9_-]` and at most 64 chars, but model
 * keys contain dots (e.g. `minicpm-v-4.6-q4_k_m`) — embedding the raw key
 * made every dotted-key download fail with "Invalid download request_id.".
 */
export function buildModelDownloadRequestId(
  key: string,
  timestamp: number,
  sequence: number,
): string {
  const suffix = `${timestamp}-${sequence}`;
  const prefix = "model-dl-";
  const keySegment = key.replace(/[^A-Za-z0-9_-]/g, "-");
  const keyBudget = Math.max(0, 64 - prefix.length - suffix.length - 1);
  return `${prefix}${keySegment.slice(0, keyBudget)}-${suffix}`;
}

export function __resetSharedModelDownloadsForTests(): void {
  sharedDownloads = {};
  downloadSubscribers.clear();
  presenceSubscribers.clear();
  activeDownloads.clear();
  nextRequestId = 0;
}

function setSharedDownload(key: string, patch: Partial<DownloadState>) {
  sharedDownloads = {
    ...sharedDownloads,
    [key]: { ...(sharedDownloads[key] ?? EMPTY_DOWNLOAD), ...patch },
  };
  for (const subscriber of downloadSubscribers) subscriber(sharedDownloads);
}

async function refreshSubscribers() {
  await Promise.all([...presenceSubscribers].map((refresh) => refresh()));
}

/**
 * Reactive model presence + download progress for the Setup affordance.
 */
export function useModelStatus(lanes: ModelLane[] = ["llm", "embed"]): UseModelStatus {
  const [records, setRecords] = useState<ModelStatusRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloads, setDownloads] = useState(sharedDownloads);
  const mountedRef = useRef(false);
  const probeIdRef = useRef(0);
  const lanesKey = lanes.join(",");

  const refresh = useCallback(async () => {
    const probeId = ++probeIdRef.current;
    if (hasLockBridge() && (await isAppLocked())) {
      if (mountedRef.current && probeId === probeIdRef.current) {
        setLoading(false);
      }
      return;
    }
    const trackedLanes = lanesKey.split(",");
    const wanted = MODEL_MANIFEST.filter((m) => trackedLanes.includes(m.lane));
    const next = await Promise.all(wanted.map(probeEntry));
    if (!mountedRef.current || probeId !== probeIdRef.current) return;
    setRecords(next);
    setLoading(false);
  }, [lanesKey]);

  useEffect(() => {
    mountedRef.current = true;
    downloadSubscribers.add(setDownloads);
    presenceSubscribers.add(refresh);
    setDownloads(sharedDownloads);
    void refresh();
    return () => {
      mountedRef.current = false;
      probeIdRef.current += 1;
      downloadSubscribers.delete(setDownloads);
      presenceSubscribers.delete(refresh);
    };
  }, [refresh]);

  const download = useCallback(async (key: string) => {
    const models = bridgeModels();
    if (!models) {
      setSharedDownload(key, { error: "Model download requires the desktop app." });
      return;
    }
    if (activeDownloads.has(key)) return;

    const requestId = buildModelDownloadRequestId(key, Date.now(), ++nextRequestId);
    setSharedDownload(key, {
      active: true,
      error: null,
      percent: 0,
      receivedBytes: 0,
      totalBytes: 0,
    });

    const unsubscribe = models.onProgress(requestId, (progress) => {
      if (activeDownloads.get(key)?.requestId !== requestId) return;
      setSharedDownload(key, {
        percent: progress.percent,
        receivedBytes: progress.receivedBytes,
        totalBytes: progress.totalBytes,
        active: !progress.done,
      });
    });
    activeDownloads.set(key, { requestId, unsubscribe });

    try {
      await models.download({ key, requestId });
      if (activeDownloads.get(key)?.requestId !== requestId) return;
      setSharedDownload(key, { active: false, percent: 100 });
      await refreshSubscribers();
      toast.success("Modèle installé", {
        id: `model-download-ok-${key}`,
        description: "Le modèle IA est prêt pour une utilisation 100 % hors-ligne.",
      });
    } catch (err) {
      if (activeDownloads.get(key)?.requestId === requestId) {
        const message = err instanceof Error ? err.message : String(err);
        const isOfflineBlock = /offline mode|requires online mode|hors[- ]ligne/i.test(message);
        const isCancelled = /cancel/i.test(message);
        const displayError = isOfflineBlock
          ? "Mode Hors-ligne actif : passez en mode En ligne pour télécharger ce modèle."
          : message;
        setSharedDownload(key, {
          active: false,
          error: isCancelled ? null : displayError,
        });
        if (isOfflineBlock) {
          toast.warning("Téléchargement bloqué en mode Hors-ligne", {
            id: "model-download-offline",
            description: "Passez en mode En ligne pour télécharger un modèle IA.",
            action: {
              label: "Passer En ligne",
              onClick: () => {
                void setRuntimeMode("online")
                  .then(() => download(key))
                  .catch((modeErr: unknown) => {
                    toast.error("Impossible de passer en mode En ligne", {
                      id: "model-download-offline-err",
                      description: modeErr instanceof Error ? modeErr.message : String(modeErr),
                    });
                  });
              },
            },
          });
        } else if (!isCancelled) {
          toast.error("Échec du téléchargement du modèle", {
            id: `model-download-error-${key}`,
            description: message,
          });
        }
      }
    } finally {
      unsubscribe();
      if (activeDownloads.get(key)?.requestId === requestId) activeDownloads.delete(key);
    }
  }, []);

  const cancel = useCallback(async (key: string) => {
    const models = bridgeModels();
    const active = activeDownloads.get(key);
    if (!models || !active) return;
    activeDownloads.delete(key);
    active.unsubscribe();
    setSharedDownload(key, { active: false });
    await models.abort(active.requestId).catch(() => undefined);
  }, []);

  const hasLlm =
    !lanes.includes("llm") || records.some((r) => r.lane === "llm" && r.state === "present");
  const hasEmbed =
    !lanes.includes("embed") || records.some((r) => r.lane === "embed" && r.state === "present");
  const ready = records.length > 0 && hasLlm && hasEmbed;

  return { records, loading, ready, downloads, refresh, download, cancel };
}
