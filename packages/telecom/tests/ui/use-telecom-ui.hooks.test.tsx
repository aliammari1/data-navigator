import { act, renderHook } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTelecomStore, DEFAULT_MAPPING } from "../../src/domain/session-store";
import { DEFAULT_STATUS_MAPPINGS } from "../../src/domain/status-definitions";
import type * as Types from "../../src/domain/types";

// ─── Boundary mocks ──────────────────────────────────────────────────────────
//
// The session store is REAL (a fresh in-memory instance bound to the host port),
// so the hook is tested against the actual single source of truth.
//   • @/composition/telecom/lib/broadcast-sync — BroadcastChannel wrapper (cross-tab)
//   • @/platform/collab/collab     — Yjs CRDT singleton (dynamic import)
//   • sonner                       — toast UI (dynamic import)

// Captures the latest broadcast handler so a test can drive a cross-tab message.
let broadcastHandler: ((msg: unknown) => void) | null = null;
const broadcastUnsub = vi.fn();
const onBroadcast = vi.fn((handler: (msg: unknown) => void) => {
  broadcastHandler = handler;
  return broadcastUnsub;
});

vi.mock("../../src/domain/broadcast-sync", () => ({
  onBroadcast: (handler: (msg: unknown) => void) => onBroadcast(handler),
}));

// A minimal Y.Map-like double that records observers and lets a test push values.
const yMappingStore = new Map<string, string>();
const observers = new Set<() => void>();
const collabCleanup = vi.fn();
const startCollabSync = vi.fn(() => collabCleanup);

const sharedMapping = {
  get: (key: string) => yMappingStore.get(key),
  set: (key: string, value: string) => {
    yMappingStore.set(key, value);
  },
  observe: vi.fn((fn: () => void) => observers.add(fn)),
  unobserve: vi.fn((fn: () => void) => observers.delete(fn)),
  /** Test helper: fire all registered mapping observers. */
  __emit: () => {
    for (const fn of observers) fn();
  },
};

telecomCollabHost.bind({
  PeerPresenceOnSection: () => null,
  RemoteCursorOverlay: () => null,
  useCurrentPage: () => undefined,
  useCollaborationEnabled: () => true,
  readLocalPeer: () => ({ id: "peer", name: "Peer" }),
  publishPresence: () => undefined,
  publishSectionCursor: () => undefined,
  clearSectionCursor: () => undefined,
  loadCollabSync: async () => ({
    sharedOverview: sharedMapping,
    sharedMapping,
    startCollabSync,
    transact: (run) => run(),
  }),
});

const toast = vi.fn();
vi.mock("sonner", () => ({ toast: (...args: unknown[]) => toast(...args) }));

import { useTelecomUI } from "../../src/ui/hooks/use-telecom-ui";
// Imported after the mocks are registered.
import { telecomCollabHost, telecomSessionStoreHost } from "../../src/ui/host-shell-ports";

const telecomStore = createTelecomStore({
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
});
telecomSessionStoreHost.bind(telecomStore);

function makeFileNameRef(value = "current.csv") {
  const ref = createRef<string>() as { current: string };
  ref.current = value;
  return ref as React.RefObject<string>;
}

function renderTelecomUI(
  overrides: Partial<{
    defaultMapping: Types.ColumnMapping;
    fileNameRef: React.RefObject<string>;
  }> = {},
) {
  const defaultMapping = overrides.defaultMapping ?? DEFAULT_MAPPING;
  const fileNameRef = overrides.fileNameRef ?? makeFileNameRef();
  return renderHook(() => useTelecomUI({ defaultMapping, fileNameRef }));
}

beforeEach(() => {
  yMappingStore.clear();
  observers.clear();
  broadcastHandler = null;
  telecomStore.setState({
    columnMapping: DEFAULT_MAPPING,
    statusMapping: [],
    fileName: "",
    reportDate: "",
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

// ─── Initial state + return shape ────────────────────────────────────────────

describe("useTelecomUI — initial state", () => {
  it("exposes every documented field with correct initial values", () => {
    const { result } = renderTelecomUI();

    // After mount the effect flips mounted to true.
    expect(result.current.mounted).toBe(true);
    expect(result.current.showMapper).toBe(false);
    expect(result.current.commandOpen).toBe(false);
    expect(result.current.installPrompt).toBeNull();

    expect(typeof result.current.setShowMapper).toBe("function");
    expect(typeof result.current.setCommandOpen).toBe("function");
    expect(typeof result.current.setInstallPrompt).toBe("function");
    expect(typeof result.current.setMapping).toBe("function");
    expect(typeof result.current.setStatusMapping).toBe("function");
  });

  it("uses the session store mapping over the provided default", () => {
    telecomStore.setState({
      columnMapping: { ...DEFAULT_MAPPING, msisdn: "STORE_MSISDN" },
    });

    const { result } = renderTelecomUI({
      defaultMapping: { ...DEFAULT_MAPPING, msisdn: "CALLER_MSISDN" },
    });

    expect(result.current.mapping.msisdn).toBe("STORE_MSISDN");
  });

  it("falls back to the live spec status mappings", () => {
    const { result } = renderTelecomUI();

    // The live list, so status edits in the spec reach every consumer.
    expect(result.current.statusMapping).toBe(DEFAULT_STATUS_MAPPINGS);
    expect(result.current.statusMapping.length).toBeGreaterThan(0);
  });
});

// ─── Store-backed values (single source of truth) ───────────────────────────

describe("useTelecomUI — session store is the source of truth", () => {
  it("reads the mapping already in the store", () => {
    telecomStore.setState({
      columnMapping: { ...DEFAULT_MAPPING, msisdn: "MY_MSISDN" },
    });

    const { result } = renderTelecomUI();

    expect(result.current.mapping.msisdn).toBe("MY_MSISDN");
    // Other fields keep their stored/default values.
    expect(result.current.mapping.amount).toBe(DEFAULT_MAPPING.amount);
  });

  it("falls back to the store's default mapping when nothing was persisted", () => {
    const { result } = renderTelecomUI();

    expect(result.current.mapping).toEqual(DEFAULT_MAPPING);
  });

  it("adds the store's codes outside the spec to the spec mappings", () => {
    const persisted: Types.StatusMapping[] = [
      {
        rawCode: "ZZZ",
        label: "Custom",
        semantic: "success",
        color: "#000",
        badgeClass: "x",
      },
    ];
    telecomStore.setState({ statusMapping: persisted });

    const { result } = renderTelecomUI();

    expect(result.current.statusMapping).toEqual([...DEFAULT_STATUS_MAPPINGS, ...persisted]);
  });

  it("never lets the store reclassify a code the spec owns", () => {
    const specCode = DEFAULT_STATUS_MAPPINGS[0]?.rawCode ?? "";
    telecomStore.setState({
      statusMapping: [
        { rawCode: specCode, label: "x", semantic: "declined", color: "#000", badgeClass: "x" },
      ],
    });

    const { result } = renderTelecomUI();

    expect(result.current.statusMapping).toBe(DEFAULT_STATUS_MAPPINGS);
  });

  it("keeps DEFAULT_STATUS_MAPPINGS when the stored statusMapping is empty", () => {
    const { result } = renderTelecomUI();

    expect(result.current.statusMapping).toEqual(DEFAULT_STATUS_MAPPINGS);
  });

  it("follows external store changes after mount", () => {
    const { result } = renderTelecomUI();
    const status: Types.StatusMapping = {
      rawCode: "LIVE",
      label: "live",
      semantic: "other",
      color: "#123",
      badgeClass: "b",
    };

    act(() => {
      telecomStore.setState({ columnMapping: { ...DEFAULT_MAPPING, region: "LIVE_REGION" } });
      telecomStore.setState({ statusMapping: [status] });
    });

    expect(result.current.mapping.region).toBe("LIVE_REGION");
    expect(result.current.statusMapping).toEqual([...DEFAULT_STATUS_MAPPINGS, status]);
  });
});

// ─── Store writes ────────────────────────────────────────────────────────────

describe("useTelecomUI — store writes", () => {
  it("writes the normalized mapping to the store", () => {
    const { result } = renderTelecomUI();

    act(() => {
      result.current.setMapping((prev) => ({ ...prev, region: "NEW_REGION" }));
    });

    expect(telecomStore.getState().columnMapping.region).toBe("NEW_REGION");
  });

  it("skips the store write when the normalized mapping is unchanged", () => {
    const { result } = renderTelecomUI();
    const before = telecomStore.getState().columnMapping;

    act(() => {
      result.current.setMapping((prev) => ({ ...prev }));
    });

    expect(telecomStore.getState().columnMapping).toBe(before);
  });

  it("writes statusMapping changes to the store", () => {
    const { result } = renderTelecomUI();

    const next: Types.StatusMapping[] = [
      { rawCode: "NEW", label: "n", semantic: "other", color: "#1", badgeClass: "b" },
    ];
    act(() => {
      result.current.setStatusMapping(next);
    });

    expect(telecomStore.getState().statusMapping).toEqual(next);
    expect(result.current.statusMapping).toEqual([...DEFAULT_STATUS_MAPPINGS, ...next]);
  });

  it("starts functional updates from the spec mappings and stores only the extra codes", () => {
    const { result } = renderTelecomUI();

    const extra: Types.StatusMapping = {
      rawCode: "EXTRA",
      label: "e",
      semantic: "other",
      color: "#2",
      badgeClass: "c",
    };
    act(() => {
      result.current.setStatusMapping((prev) => [...prev, extra]);
    });

    expect(telecomStore.getState().statusMapping).toEqual([extra]);
  });
});

// ─── setMapping wrapper (normalization) ──────────────────────────────────────

describe("useTelecomUI — setMapping normalization", () => {
  it("normalizes a direct (non-function) mapping value, restoring blanked critical fields", () => {
    const { result } = renderTelecomUI();

    act(() => {
      result.current.setMapping({ ...DEFAULT_MAPPING, amount: "" });
    });

    // amount is a critical field → restored to its default rather than left "".
    expect(result.current.mapping.amount).toBe(DEFAULT_MAPPING.amount);
  });

  it("normalizes a function updater's result and passes the previous mapping in", () => {
    const { result } = renderTelecomUI();

    let seenPrev: Types.ColumnMapping | null = null;
    act(() => {
      result.current.setMapping((prev) => {
        seenPrev = prev;
        return { ...prev, status: "" };
      });
    });

    expect(seenPrev).not.toBeNull();
    // status is critical → blank restored to default.
    expect(result.current.mapping.status).toBe(DEFAULT_MAPPING.status);
  });

  it("preserves an optional field left empty (not force-defaulted)", () => {
    const { result } = renderTelecomUI();

    act(() => {
      result.current.setMapping((prev) => ({ ...prev, retryCount: "" }));
    });

    // retryCount is optional → empty string survives normalization.
    expect(result.current.mapping.retryCount).toBe("");
  });

  it("keeps a non-empty custom value for a critical field", () => {
    const { result } = renderTelecomUI();

    act(() => {
      result.current.setMapping((prev) => ({ ...prev, msisdn: "PHONE" }));
    });

    expect(result.current.mapping.msisdn).toBe("PHONE");
  });
});

// ─── Simple setters ──────────────────────────────────────────────────────────

describe("useTelecomUI — simple setters", () => {
  it("toggles showMapper", () => {
    const { result } = renderTelecomUI();

    act(() => result.current.setShowMapper(true));
    expect(result.current.showMapper).toBe(true);

    act(() => result.current.setShowMapper(false));
    expect(result.current.showMapper).toBe(false);
  });

  it("sets commandOpen via its setter", () => {
    const { result } = renderTelecomUI();

    act(() => result.current.setCommandOpen(true));
    expect(result.current.commandOpen).toBe(true);
  });

  it("sets and clears installPrompt", () => {
    const { result } = renderTelecomUI();
    const evt = new Event("beforeinstallprompt");

    act(() => result.current.setInstallPrompt(evt));
    expect(result.current.installPrompt).toBe(evt);

    act(() => result.current.setInstallPrompt(null));
    expect(result.current.installPrompt).toBeNull();
  });
});

// ─── F2 — beforeinstallprompt ────────────────────────────────────────────────

describe("useTelecomUI — beforeinstallprompt (F2)", () => {
  it("captures the event, prevents default, and stores it", () => {
    const { result } = renderTelecomUI();

    const evt = new Event("beforeinstallprompt", { cancelable: true });
    const preventDefault = vi.spyOn(evt, "preventDefault");

    act(() => {
      window.dispatchEvent(evt);
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(result.current.installPrompt).toBe(evt);
  });

  it("removes the listener on unmount (no capture after teardown)", () => {
    const { result, unmount } = renderTelecomUI();
    unmount();

    act(() => {
      window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true }));
    });

    // Listener removed → state stayed at its last value (null, never set).
    expect(result.current.installPrompt).toBeNull();
  });
});

// ─── F19 — Ctrl/Cmd+K shortcut ───────────────────────────────────────────────

describe("useTelecomUI — command palette shortcut (F19)", () => {
  it("toggles commandOpen on Ctrl+K and prevents default", () => {
    const { result } = renderTelecomUI();

    const evt = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, cancelable: true });
    const preventDefault = vi.spyOn(evt, "preventDefault");

    act(() => document.dispatchEvent(evt));

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(result.current.commandOpen).toBe(true);
  });

  it("toggles commandOpen on Cmd+K (metaKey)", () => {
    const { result } = renderTelecomUI();

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }));
    });

    expect(result.current.commandOpen).toBe(true);
  });

  it("flips commandOpen back to false on a second press (toggle)", () => {
    const { result } = renderTelecomUI();

    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true })));
    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true })));

    expect(result.current.commandOpen).toBe(false);
  });

  it("ignores 'k' without a modifier key", () => {
    const { result } = renderTelecomUI();

    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k" })));

    expect(result.current.commandOpen).toBe(false);
  });

  it("ignores other keys held with a modifier", () => {
    const { result } = renderTelecomUI();

    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "j", ctrlKey: true })));

    expect(result.current.commandOpen).toBe(false);
  });

  it("stops toggling after unmount (listener removed)", () => {
    const { result, unmount } = renderTelecomUI();
    unmount();

    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true })));

    expect(result.current.commandOpen).toBe(false);
  });
});

// ─── F10 — BroadcastChannel cross-tab toast ──────────────────────────────────

describe("useTelecomUI — cross-tab file-loaded toast (F10)", () => {
  it("subscribes to onBroadcast and returns its unsubscribe on unmount", () => {
    const { unmount } = renderTelecomUI();

    expect(onBroadcast).toHaveBeenCalledTimes(1);
    unmount();
    expect(broadcastUnsub).toHaveBeenCalledTimes(1);
  });

  it("toasts when another tab loads a DIFFERENT file", async () => {
    renderTelecomUI({ fileNameRef: makeFileNameRef("mine.csv") });

    await act(async () => {
      broadcastHandler?.({ type: "FILE_LOADED", fileName: "other.csv" });
      // Allow the dynamic import("sonner").then(...) microtask to settle.
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(toast).toHaveBeenCalledTimes(1);
    const [message, opts] = toast.mock.calls[0];
    expect(message).toContain("other.csv");
    expect(opts).toMatchObject({ description: expect.any(String) });
  });

  it("does NOT toast when the broadcast file matches the current file", async () => {
    renderTelecomUI({ fileNameRef: makeFileNameRef("same.csv") });

    await act(async () => {
      broadcastHandler?.({ type: "FILE_LOADED", fileName: "same.csv" });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(toast).not.toHaveBeenCalled();
  });

  it("ignores broadcast messages of other types", async () => {
    renderTelecomUI({ fileNameRef: makeFileNameRef("mine.csv") });

    await act(async () => {
      broadcastHandler?.({ type: "FILTER_CHANGE", filter: {} });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(toast).not.toHaveBeenCalled();
  });
});

// ─── F4 — Yjs collab mapping observer ────────────────────────────────────────

describe("useTelecomUI — Yjs collab sync (F4)", () => {
  it("starts collab sync and observes the shared mapping after mount", async () => {
    renderTelecomUI();

    // The collab effect imports the module dynamically; let it resolve.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(startCollabSync).toHaveBeenCalledTimes(1);
    expect(sharedMapping.observe).toHaveBeenCalledTimes(1);
  });

  it("applies shared-mapping values into local mapping when an observer fires", async () => {
    const { result } = renderTelecomUI();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    act(() => {
      sharedMapping.set("operator", "REMOTE_OP");
      sharedMapping.__emit();
    });

    expect(result.current.mapping.operator).toBe("REMOTE_OP");
  });

  it("only overrides keys present in the shared map (undefined keys keep local value)", async () => {
    const { result } = renderTelecomUI();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const before = result.current.mapping.msisdn;

    act(() => {
      // Only set `region`; msisdn stays undefined in the shared map.
      sharedMapping.set("region", "REMOTE_REGION");
      sharedMapping.__emit();
    });

    expect(result.current.mapping.region).toBe("REMOTE_REGION");
    expect(result.current.mapping.msisdn).toBe(before);
  });

  it("restores a critical field to default when the shared map blanks it (normalize)", async () => {
    const { result } = renderTelecomUI();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    act(() => {
      sharedMapping.set("transactionId", "");
      sharedMapping.__emit();
    });

    // Empty string IS applied (v !== undefined) but normalizeColumnMapping then
    // restores the critical default.
    expect(result.current.mapping.transactionId).toBe(DEFAULT_MAPPING.transactionId);
  });

  it("tears down collab (cleanup + unobserve) on unmount", async () => {
    const { unmount } = renderTelecomUI();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    unmount();

    expect(collabCleanup).toHaveBeenCalledTimes(1);
    expect(sharedMapping.unobserve).toHaveBeenCalledTimes(1);
  });
});
