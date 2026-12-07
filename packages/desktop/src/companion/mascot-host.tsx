"use client";

import {
  type ComponentType,
  createContext,
  type ElementType,
  type ReactNode,
  useContext,
} from "react";

/** Dataset facts the mascot reads to scope questions and flag quality issues. */
export interface MascotDataset {
  id: string;
  name: string;
  qualityScore?: number | null;
}

/** Page the mascot's command card can navigate to. */
export interface MascotDestination {
  href: string;
  title: string;
  description: string;
  keywords?: string[];
  icon: ElementType;
}

/** Signed-in user facts the mascot uses to gate asking and navigation. */
export interface MascotUser {
  isGuest?: boolean;
  permissions?: readonly string[];
}

/** Props the host's chat glance card receives; the host binds the chat store itself. */
export interface MascotGlanceProps {
  side: "left" | "right";
  scopeLabel: string | null;
  onOpenChat: () => void;
  /** Called after a clarification answer was submitted to the assistant. */
  onAnswered: () => void;
}

/** Host services behind the Moudir mascot: router, theme, workspace data, access and assistant chat. */
export interface MascotHost {
  usePathname: () => string | null;
  useRouter: () => { push: (href: string) => void };
  useTheme: () => { resolvedTheme?: string; setTheme: (theme: string) => void };
  useDatasets: () => {
    datasets: MascotDataset[];
    activeDatasetId: string | null;
    setActiveDataset: (id: string) => void;
  };
  /** Formatted telecom reporting period, or `null` when none is selected. */
  usePeriodLabel: () => string | null;
  useCanUpload: () => boolean;
  /** Pages the user may see, already filtered by role and guest permissions. */
  useDestinations: (user?: MascotUser) => MascotDestination[];
  isSupportedImportPath: (path: string) => boolean;
  chat: {
    useSummary: () => {
      status: string;
      busy: boolean;
      pendingQuestions: number;
      activeFilters: Array<{ field: string; value: unknown }>;
    };
    setPendingPrompt: (prompt: string) => void;
    newConversation: () => void;
    GlanceCard: ComponentType<MascotGlanceProps>;
  };
}

const MascotHostContext = createContext<MascotHost | null>(null);

/** Supplies host bindings to the Moudir mascot and its awareness hooks. */
export function MascotHostProvider({ host, children }: { host: MascotHost; children: ReactNode }) {
  return <MascotHostContext.Provider value={host}>{children}</MascotHostContext.Provider>;
}

export function useMascotHost(): MascotHost {
  const host = useContext(MascotHostContext);
  if (!host) {
    throw new Error("Moudir mascot must render inside MascotHostProvider.");
  }
  return host;
}
