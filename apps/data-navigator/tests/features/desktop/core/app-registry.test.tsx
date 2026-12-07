/**
 * Behavioral tests for @/composition/desktop/core/app-registry
 *
 * The module is a static registry — no IO, no hooks, no network.
 * Feature screens are mocked so the lazy loaders resolve instantly,
 * and lucide-react so icon components resolve cleanly in jsdom.
 *
 * Coverage targets:
 *  - DESKTOP_APPS array structure and completeness
 *  - getApp() happy path and miss
 *  - LAUNCHER_APPS and PINNED_APPS derived arrays
 *  - Every property contract on DesktopApp
 */

import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// ── Mocks ────────────────────────────────────────────────────────────────────

// Mock lucide-react icons the registry itself uses (cheap, stable stubs), and
// fall back to the REAL exports (via importOriginal) for everything else. This
// test's captured dynamic() loaders transitively import whichever screens the
// desktop registry lazy-loads, so the icon surface here is effectively
// "every icon any screen in the app uses", not just the registry's own icons —
// a hand-enumerated list drifts every time a screen adds a new icon. Falling
// back to the real component for unlisted icons removes that maintenance trap
// (per vitest's own guidance for partial-mocking a module).
vi.mock("lucide-react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("lucide-react")>();
  const icon = (name: string) => {
    const C = () => null;
    C.displayName = name;
    return C;
  };
  return {
    ...actual,
    Activity: icon("Activity"),
    BarChart3: icon("BarChart3"),
    Bot: icon("Bot"),
    Brain: icon("Brain"),
    Clapperboard: icon("Clapperboard"),
    Database: icon("Database"),
    Eye: icon("Eye"),
    FileSpreadsheet: icon("FileSpreadsheet"),
    FileText: icon("FileText"),
    FlaskConical: icon("FlaskConical"),
    Folders: icon("Folders"),
    Gauge: icon("Gauge"),
    GitBranch: icon("GitBranch"),
    HelpCircle: icon("HelpCircle"),
    History: icon("History"),
    LayoutDashboard: icon("LayoutDashboard"),
    Map: icon("Map"),
    MessageCircle: icon("MessageCircle"),
    Microscope: icon("Microscope"),
    Radio: icon("Radio"),
    Receipt: icon("Receipt"),
    Scale: icon("Scale"),
    Settings: icon("Settings"),
    Sparkles: icon("Sparkles"),
    Table2: icon("Table2"),
    Terminal: icon("Terminal"),
    Trash2: icon("Trash2"),
    TrendingUp: icon("TrendingUp"),
    Upload: icon("Upload"),
    Users: icon("Users"),
  };
});

// Mock all the feature screen imports so the lazy loaders resolve to stubs.
vi.mock("@dn/ai-assistant/components", () => ({
  MoudirChatScreen: () => null,
}));
vi.mock("@/adapters/import/DataImportScreen", () => ({ default: () => null }));
vi.mock("@/adapters/catalog/folders-screen-host", () => ({ default: () => null }));
vi.mock("@dn/collaboration/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dn/collaboration/ui")>()),
  CollaborationHostedScreen: () => null,
}));
vi.mock("@/composition/shell/screens/shell-overview-screen", () => ({
  ShellOverviewScreen: () => null,
}));
vi.mock("@/adapters/desktop/desktop-apps", () => ({
  RecycleBinScreen: () => null,
  FileExplorerScreen: () => null,
  StickyNotesApp: () => null,
}));
vi.mock("@dn/telecom/ui/screens/TelecomDesktopScreen", () => ({
  TelecomDesktopScreen: () => null,
}));
vi.mock("@/adapters/settings/settings-screen", () => ({ default: () => null }));

// ── Import the real module AFTER mocks are registered ────────────────────────
import {
  DESKTOP_APPS,
  type DesktopApp,
  getApp,
  LAUNCHER_APPS,
  PINNED_APPS,
} from "@/composition/desktop/core/app-registry";

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Known IDs that must exist in the registry. */
const KNOWN_IDS = [
  "moudir-chat",
  "telecom",
  "upload",
  "folders",
  "collaboration",
  "diagnostics",
  "recycle-bin",
  "settings",
  "document-editor",
] as const;

// ── DESKTOP_APPS ─────────────────────────────────────────────────────────────

describe("DESKTOP_APPS", () => {
  it("is a non-empty array", () => {
    // Arrange / Act: imported at module level
    // Assert
    expect(Array.isArray(DESKTOP_APPS)).toBe(true);
    expect(DESKTOP_APPS.length).toBeGreaterThan(0);
  });

  it("contains exactly 17 app entries", () => {
    expect(DESKTOP_APPS).toHaveLength(17);
  });

  it("every entry has a non-empty string id", () => {
    for (const app of DESKTOP_APPS) {
      expect(typeof app.id).toBe("string");
      expect(app.id.length).toBeGreaterThan(0);
    }
  });

  it("every entry has a non-empty string title", () => {
    for (const app of DESKTOP_APPS) {
      expect(typeof app.title).toBe("string");
      expect(app.title.length).toBeGreaterThan(0);
    }
  });

  it("every entry has a non-empty string blurb", () => {
    for (const app of DESKTOP_APPS) {
      expect(typeof app.blurb).toBe("string");
      expect(app.blurb.length).toBeGreaterThan(0);
    }
  });

  it("every entry has an icon component", () => {
    for (const app of DESKTOP_APPS) {
      expect(["function", "object"]).toContain(typeof app.icon);
    }
  });

  it("every hue is a number in [0, 360]", () => {
    for (const app of DESKTOP_APPS) {
      expect(typeof app.hue).toBe("number");
      expect(app.hue).toBeGreaterThanOrEqual(0);
      expect(app.hue).toBeLessThanOrEqual(360);
    }
  });

  it("every defaultSize has positive integer w and h", () => {
    for (const app of DESKTOP_APPS) {
      expect(app.defaultSize).toBeDefined();
      expect(app.defaultSize.w).toBeGreaterThan(0);
      expect(app.defaultSize.h).toBeGreaterThan(0);
    }
  });

  it("all IDs are unique", () => {
    const ids = DESKTOP_APPS.map((a) => a.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it("contains all known required app IDs", () => {
    const ids = new Set(DESKTOP_APPS.map((a) => a.id));
    for (const id of KNOWN_IDS) {
      expect(ids.has(id), `Missing expected app id: ${id}`).toBe(true);
    }
  });

  it("every entry has either a Component or a route (but not necessarily both)", () => {
    for (const app of DESKTOP_APPS) {
      const hasComponent = app.Component !== undefined;
      const hasRoute = typeof app.route === "string" && app.route.length > 0;
      expect(hasComponent || hasRoute, `App "${app.id}" has neither Component nor route`).toBe(
        true,
      );
    }
  });

  it("singleInstance is boolean or undefined when present", () => {
    for (const app of DESKTOP_APPS) {
      if (app.singleInstance !== undefined) {
        expect(typeof app.singleInstance).toBe("boolean");
      }
    }
  });

  it("inLauncher is boolean or undefined when present", () => {
    for (const app of DESKTOP_APPS) {
      if (app.inLauncher !== undefined) {
        expect(typeof app.inLauncher).toBe("boolean");
      }
    }
  });

  it("pinned is boolean or undefined when present", () => {
    for (const app of DESKTOP_APPS) {
      if (app.pinned !== undefined) {
        expect(typeof app.pinned).toBe("boolean");
      }
    }
  });
});

// ── Individual app properties ─────────────────────────────────────────────────

describe("individual app property contracts", () => {
  it("telecom uses a native Component (shares IPC bridge + stores), not a route", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "telecom")!;
    expect(app.Component).toBeDefined();
    expect(app.route).toBeUndefined();
  });

  it("recycle-bin has inLauncher set to true", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "recycle-bin")!;
    expect(app.inLauncher).toBe(true);
  });

  it("settings is singleInstance, inLauncher, and pinned", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "settings")!;
    expect(app.singleInstance).toBe(true);
    expect(app.inLauncher).toBe(true);
    expect(app.pinned).toBe(true);
  });

  it("moudir-chat is singleInstance and pinned", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "moudir-chat")!;
    expect(app.singleInstance).toBe(true);
    expect(app.pinned).toBe(true);
  });

  it("diagnostics is singleInstance", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "diagnostics")!;
    expect(app.singleInstance).toBe(true);
  });

  it("telecom is singleInstance and inLauncher", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "telecom")!;
    expect(app.singleInstance).toBe(true);
    expect(app.inLauncher).toBe(true);
  });

  it("recycle-bin defaultSize is 620 x 540", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "recycle-bin")!;
    expect(app.defaultSize).toEqual({ w: 620, h: 540 });
  });

  it("telecom hue is 18", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "telecom")!;
    expect(app.hue).toBe(18);
  });

  it("moudir-chat hue is 268", () => {
    const app = DESKTOP_APPS.find((a) => a.id === "moudir-chat")!;
    expect(app.hue).toBe(268);
  });
});

// ── getApp ───────────────────────────────────────────────────────────────────

describe("getApp", () => {
  it("returns the correct app for a known id", () => {
    // Arrange
    const expected = DESKTOP_APPS.find((a) => a.id === "moudir-chat");

    // Act
    const result = getApp("moudir-chat");

    // Assert
    expect(result).toBe(expected);
  });

  it("resolves legacy moudir alias to moudir-chat", () => {
    const expected = DESKTOP_APPS.find((a) => a.id === "moudir-chat");
    expect(getApp("moudir")).toBe(expected);
  });

  it("returns undefined for an unknown id", () => {
    expect(getApp("does-not-exist")).toBeUndefined();
  });

  it("returns undefined for an empty string", () => {
    expect(getApp("")).toBeUndefined();
  });

  it("is case-sensitive (uppercase id is not found)", () => {
    // The MAP key is the lowercase id; uppercase misses.
    expect(getApp("TELECOM")).toBeUndefined();
  });

  it("returns each known app by id", () => {
    for (const id of KNOWN_IDS.filter((id) => id !== "collaboration")) {
      const app = getApp(id);
      expect(app, `getApp("${id}") should return an app`).toBeDefined();
      expect(app!.id).toBe(id);
    }
  });

  it("keeps collaboration closed in Offline mode and open in Online mode", async () => {
    const { useRuntimeMode } = await import("@/adapters/runtime-mode");
    useRuntimeMode.setState({ mode: "offline" });
    expect(getApp("collaboration")).toBeUndefined();

    useRuntimeMode.setState({ mode: "online" });
    expect(getApp("collaboration")?.id).toBe("collaboration");
    useRuntimeMode.setState({ mode: "offline" });
  });

  it("returns the telecom app with its native Component", () => {
    const app = getApp("telecom");
    expect(app?.Component).toBeDefined();
    expect(app?.route).toBeUndefined();
  });

  it("returned app object is the same reference as in DESKTOP_APPS", () => {
    // Verifies the implementation uses the MAP (identity lookup, not a clone).
    const fromMap = getApp("settings");
    const fromArray = DESKTOP_APPS.find((a) => a.id === "settings");
    expect(fromMap).toBe(fromArray);
  });
});

// ── LAUNCHER_APPS ─────────────────────────────────────────────────────────────

describe("LAUNCHER_APPS", () => {
  it("is a subset of DESKTOP_APPS", () => {
    for (const app of LAUNCHER_APPS) {
      expect(DESKTOP_APPS).toContain(app);
    }
  });

  it("contains only apps where inLauncher !== false", () => {
    for (const app of LAUNCHER_APPS) {
      expect(app.inLauncher).not.toBe(false);
    }
  });

  it("includes the recycle-bin app (inLauncher: true)", () => {
    const ids = LAUNCHER_APPS.map((a) => a.id);
    expect(ids).toContain("recycle-bin");
  });

  it("includes the settings app (inLauncher: true)", () => {
    const ids = LAUNCHER_APPS.map((a) => a.id);
    expect(ids).toContain("settings");
  });

  it("includes the telecom app", () => {
    const ids = LAUNCHER_APPS.map((a) => a.id);
    expect(ids).toContain("telecom");
  });

  it("lists the PDF viewer and the Excel/Word/PowerPoint apps but hides the shared document-editor engine", () => {
    const ids = LAUNCHER_APPS.map((a) => a.id);
    for (const id of [
      "pdf-viewer",
      "excel",
      "word",
      "powerpoint",
      "files",
      "data-explorer",
      "charts",
    ])
      expect(ids).toContain(id);
    expect(ids).not.toContain("document-editor");
  });

  it("has exactly 16 launcher entries", () => {
    // 17 total apps, only the shared document-editor engine is hidden
    expect(LAUNCHER_APPS).toHaveLength(16);
  });
});

// ── PINNED_APPS ───────────────────────────────────────────────────────────────

describe("PINNED_APPS", () => {
  it("is a subset of DESKTOP_APPS", () => {
    for (const app of PINNED_APPS) {
      expect(DESKTOP_APPS).toContain(app);
    }
  });

  it("contains only apps with pinned: true", () => {
    for (const app of PINNED_APPS) {
      expect(app.pinned).toBe(true);
    }
  });

  it("includes settings (pinned: true)", () => {
    const ids = PINNED_APPS.map((a) => a.id);
    expect(ids).toContain("settings");
  });

  it("includes moudir-chat (pinned: true)", () => {
    const ids = PINNED_APPS.map((a) => a.id);
    expect(ids).toContain("moudir-chat");
  });

  it("includes telecom (pinned: true)", () => {
    const ids = PINNED_APPS.map((a) => a.id);
    expect(ids).toContain("telecom");
  });

  it("does not include recycle-bin (not pinned)", () => {
    const ids = PINNED_APPS.map((a) => a.id);
    expect(ids).not.toContain("recycle-bin");
  });

  it("has exactly 3 pinned apps", () => {
    // moudir-chat, telecom, settings
    expect(PINNED_APPS).toHaveLength(3);
  });

  it("every pinned app is also in LAUNCHER_APPS or at least in DESKTOP_APPS", () => {
    for (const app of PINNED_APPS) {
      expect(DESKTOP_APPS).toContain(app);
    }
  });
});

// ── Type-level shape contract ─────────────────────────────────────────────────

describe("DesktopApp type shape at runtime", () => {
  it("every app has an id, title, blurb, icon, hue, and defaultSize", () => {
    const requiredKeys: (keyof DesktopApp)[] = [
      "id",
      "title",
      "blurb",
      "icon",
      "hue",
      "defaultSize",
    ];
    for (const app of DESKTOP_APPS) {
      for (const key of requiredKeys) {
        expect(app[key], `App "${app.id}" is missing key "${key}"`).toBeDefined();
      }
    }
  });

  it("optional keys (route, singleInstance, inLauncher, pinned, Component) are absent or typed correctly", () => {
    for (const app of DESKTOP_APPS) {
      if (app.route !== undefined) expect(typeof app.route).toBe("string");
      if (app.singleInstance !== undefined) expect(typeof app.singleInstance).toBe("boolean");
      if (app.inLauncher !== undefined) expect(typeof app.inLauncher).toBe("boolean");
      if (app.pinned !== undefined) expect(typeof app.pinned).toBe("boolean");
      if (app.Component !== undefined) expect(typeof app.Component).toBe("function");
    }
  });
});

// ── lazy screens (covers the `d()` helper) ───────────────────────────────────

describe("lazy app screens", () => {
  it("shows the loading placeholder until the screen module resolves", async () => {
    const Screen = DESKTOP_APPS[0].Component!;
    render(<Screen />);
    const loadingShown = screen.queryByText("Chargement…") !== null;
    await waitFor(() => expect(screen.queryByText("Chargement…")).toBeNull());
    expect(loadingShown).toBe(true);
  });
});
