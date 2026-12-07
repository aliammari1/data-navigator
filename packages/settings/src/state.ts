/** Persisted application preferences shape. The host owns the store; panels read it through `SettingsHost.useSettings`. */

export type AccentColor = "blue" | "indigo" | "violet" | "cyan" | "emerald" | "amber" | "rose";
export type DensityMode = "compact" | "comfortable" | "spacious";
export type SidebarStyle = "dark" | "glass" | "minimal";

export interface NotificationSettings {
  uploads: boolean;
  queries: boolean;
  errors: boolean;
  collaboration: boolean;
  digest: boolean;
}

export interface DataSettings {
  autoRefreshInterval: number; // seconds, 0 = off
  defaultRowLimit: number;
  defaultDateFormat: string;
  numberLocale: string;
  decimalSeparator: "." | ",";
  nullDisplay: string;
  enableQueryHistory: boolean;
}

export interface PerformanceSettings {
  duckdbWorkers: number;
  enableWASMStreaming: boolean;
  maxMemoryMB: number;
  cacheQueries: boolean;
  virtualizeThreshold: number; // rows above which to enable virtual scroll
  cacheMode: "balanced" | "low-memory";
}

export type DashboardRole = "owner" | "editor" | "viewer";

export interface SettingsState {
  // Legacy (preserved)
  maxFileSize: number;
  maxFiles: number;
  defaultFolderId: string | null;
  theme: "light" | "dark" | "system";

  // Device role (local, non-authenticated — gates UI affordances, not real auth)
  role: DashboardRole;

  // Appearance
  accentColor: AccentColor;
  density: DensityMode;
  sidebarStyle: SidebarStyle;
  animationsEnabled: boolean;
  sidebarPinned: boolean;
  showBreadcrumbs: boolean;
  compactNumbers: boolean;

  // Data
  data: DataSettings;

  // Performance
  performance: PerformanceSettings;

  // AI
  // Off by default: the deterministic validators (validate.ts) already catch the
  // dangerous cases, and skipping the batched critic LLM pass shaves a serialized
  // model call off every analysis run. Opt in only when stricter review is wanted.
  enableAiCritic: boolean;

  enableMoudirMemory: boolean;
  enableMoudirSandbox: boolean;

  // Notifications
  notifications: NotificationSettings;

  // Pinned nav items
  pinnedItems: string[];

  // Actions
  setMaxFileSize: (size: number) => void;
  setMaxFiles: (count: number) => void;
  setDefaultFolderId: (id: string | null) => void;
  setTheme: (theme: "light" | "dark" | "system") => void;
  setRole: (role: DashboardRole) => void;
  setAccentColor: (color: AccentColor) => void;
  setDensity: (density: DensityMode) => void;
  setSidebarStyle: (style: SidebarStyle) => void;
  setAnimationsEnabled: (v: boolean) => void;
  setSidebarPinned: (v: boolean) => void;
  setShowBreadcrumbs: (v: boolean) => void;
  setCompactNumbers: (v: boolean) => void;
  setData: (patch: Partial<DataSettings>) => void;
  setPerformance: (patch: Partial<PerformanceSettings>) => void;
  setEnableAiCritic: (v: boolean) => void;
  setEnableMoudirMemory: (v: boolean) => void;
  setEnableMoudirSandbox: (v: boolean) => void;
  setNotifications: (patch: Partial<NotificationSettings>) => void;
  togglePinnedItem: (href: string) => void;
  resetToDefaults: () => void;
}
