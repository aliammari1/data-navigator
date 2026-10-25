"use client";

import {
  Bell,
  Brain,
  Building2,
  ChevronRight,
  Database,
  HardDrive,
  Info,
  Keyboard,
  Palette,
  RotateCcw,
  Sparkles,
  User,
  Wifi,
  Zap,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { lazy, Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { useSettingsStore } from "@/core/stores/settings-store";
import { ScreenLoading } from "@/features/dashboard-shell/components/screen-state";
import { useAppCommands, useRegisterPages } from "@/features/desktop/core/menu/app-commands";
import { useWindowId } from "@/features/desktop/core/menu/window-context";
import { cn } from "@/shared/utils";

/**
 * Settings shell.
 *
 * This is intentionally lean: tab chrome + lazy per-panel mounting only. The
 * previous 738-line monolith subscribed to the WHOLE store (re-rendering every
 * panel on every keystroke), hand-rolled inaccessible controls, fired a SQLite
 * write per intermediate value, and animated unconditionally. All of that now
 * lives in the per-tab panels, which each subscribe to narrow selector slices.
 *
 * Persistence is automatic (every committed change writes through the store's
 * drizzle adapter), so there is no fake "Save" button — feedback is a toast and
 * the real durable controls are in the Storage tab (export / import / quota).
 */

const AppearancePanel = lazy(() =>
  import("../components/panels/appearance-panel").then((m) => ({
    default: m.AppearancePanel,
  })),
);
const DataPanel = lazy(() =>
  import("../components/panels/data-panel").then((m) => ({
    default: m.DataPanel,
  })),
);
const PerformancePanel = lazy(() =>
  import("../components/panels/performance-panel").then((m) => ({
    default: m.PerformancePanel,
  })),
);
const NotificationsPanel = lazy(() =>
  import("../components/panels/notifications-panel").then((m) => ({
    default: m.NotificationsPanel,
  })),
);
const AccountPanel = lazy(() =>
  import("../components/panels/account-panel").then((m) => ({
    default: m.AccountPanel,
  })),
);
const StoragePanel = lazy(() =>
  import("../components/panels/storage-panel").then((m) => ({
    default: m.StoragePanel,
  })),
);
const ShortcutsPanel = lazy(() =>
  import("../components/panels/shortcuts-panel").then((m) => ({
    default: m.ShortcutsPanel,
  })),
);
const AboutPanel = lazy(() =>
  import("../components/panels/about-panel").then((m) => ({
    default: m.AboutPanel,
  })),
);
const ConnectionPanel = lazy(() =>
  import("../components/panels/connection-panel").then((m) => ({
    default: m.ConnectionPanel,
  })),
);
const AiPanel = lazy(() =>
  import("../components/panels/ai-panel").then((m) => ({
    default: m.AiPanel,
  })),
);
const MoudirPanel = lazy(() =>
  import("../components/panels/moudir-panel").then((m) => ({
    default: m.MoudirPanel,
  })),
);
const BrandingPanel = lazy(() =>
  import("../components/panels/branding-panel").then((m) => ({
    default: m.BrandingPanel,
  })),
);

const TABS = [
  { id: "appearance", label: "Apparence", icon: Palette, Panel: AppearancePanel },
  { id: "data", label: "Données", icon: Database, Panel: DataPanel },
  { id: "performance", label: "Performances", icon: Zap, Panel: PerformancePanel },
  { id: "ai", label: "IA", icon: Brain, Panel: AiPanel },
  { id: "moudir", label: "Moudir", icon: Sparkles, Panel: MoudirPanel },
  { id: "account", label: "Compte", icon: User, Panel: AccountPanel },
  { id: "connection", label: "Connexion", icon: Wifi, Panel: ConnectionPanel },
  { id: "notifications", label: "Notifications", icon: Bell, Panel: NotificationsPanel },
  { id: "storage", label: "Stockage", icon: HardDrive, Panel: StoragePanel },
  { id: "branding", label: "Image de marque", icon: Building2, Panel: BrandingPanel },
  { id: "shortcuts", label: "Raccourcis", icon: Keyboard, Panel: ShortcutsPanel },
  { id: "about", label: "À propos", icon: Info, Panel: AboutPanel },
] as const;

type TabId = (typeof TABS)[number]["id"];

/** Desktop menu and settings rail share the same tab metadata. */
const MENU_PAGES = TABS.map(({ id, label, icon }) => ({ id, label, icon }));

const TAB_IDS = new Set<string>(TABS.map((t) => t.id));

function PanelFallback() {
  return <ScreenLoading label="Chargement des paramètres…" className="py-10" />;
}

function isTabId(value: string | null): value is TabId {
  return value != null && TAB_IDS.has(value);
}

export default function SettingsScreen() {
  // Lets other screens deep-link straight to a tab, e.g.
  // `/dashboard/settings?tab=branding` from a "manage in Settings" link.
  const router = useRouter();
  const windowId = useWindowId();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<TabId>(
    isTabId(requestedTab) ? requestedTab : "appearance",
  );

  useEffect(() => {
    setActiveTab(isTabId(requestedTab) ? requestedTab : "appearance");
  }, [requestedTab]);

  const selectTab = (tab: TabId) => {
    setActiveTab(tab);
    if (windowId) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`/dashboard/settings?${params.toString()}`);
  };

  // Animations respect BOTH the user's app setting and OS reduced-motion.
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);
  const prefersReduced = useReducedMotion();
  const animate = animationsEnabled && !prefersReduced;

  const resetToDefaults = useSettingsStore((s) => s.resetToDefaults);

  const handleReset = () => {
    resetToDefaults();
    toast.success("Paramètres réinitialisés avec succès");
  };

  // Surface the tabs in the desktop menu bar (Affichage + "Sections") and let
  // menu items drive the existing tab state.
  useRegisterPages(windowId, MENU_PAGES, activeTab);
  useAppCommands("settings", {
    reset: () => handleReset(),
    navigate: (payload) => {
      const pageId = (payload as { pageId?: string } | undefined)?.pageId;
      if (pageId && TAB_IDS.has(pageId)) selectTab(pageId as TabId);
    },
  });

  const active = TABS.find((t) => t.id === activeTab) ?? TABS[0];
  const ActivePanel = active.Panel;

  return (
    <div className="flex h-full min-h-0 text-foreground">
      {/* SettingsEffects is now mounted globally in DashboardClientShell. */}

      {/* Left rail */}
      <aside className="hidden w-56 flex-none space-y-0.5 overflow-y-auto border-r border-border/80 p-3 md:block">
        <div className="mb-2 px-3 py-2">
          <h1 className="text-base font-semibold text-foreground">Paramètres</h1>
          <p className="text-xs text-muted-foreground">
            Préférences et diagnostics de l&apos;application
          </p>
        </div>
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => selectTab(tab.id)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "bg-primary/15 text-primary border-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent border-transparent",
              )}
            >
              <Icon className="w-4 h-4 flex-none" />
              {tab.label}
              {isActive && <ChevronRight className="w-3 h-3 ml-auto" />}
            </button>
          );
        })}
      </aside>

      {/* Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex flex-none flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-4 md:px-6">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-foreground capitalize">
              {active.label}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Les modifications sont enregistrées automatiquement.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Réinitialiser les paramètres
          </button>
        </div>

        {/* Mobile tab strip */}
        <div className="md:hidden flex gap-1 overflow-x-auto px-4 py-2 border-b border-border/80">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => selectTab(tab.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs whitespace-nowrap border",
                  isActive
                    ? "bg-primary/15 text-primary border-primary/25"
                    : "text-muted-foreground border-transparent",
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-8 md:py-6">
          <div
            className={cn("mx-auto w-full", activeTab === "branding" ? "max-w-6xl" : "max-w-4xl")}
          >
            <motion.div
              key={activeTab}
              initial={animate ? { opacity: 0, y: 8 } : false}
              animate={animate ? { opacity: 1, y: 0 } : { opacity: 1 }}
              transition={{ duration: animate ? 0.15 : 0 }}
              className={cn("space-y-5", activeTab === "branding" ? "max-w-5xl" : "max-w-2xl")}
            >
              <Suspense fallback={<PanelFallback />}>
                <ActivePanel />
              </Suspense>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
