/**
 * @dn/plugin-sdk - Feature plugin contracts and types
 */

/**
 * Screen contribution provided by a feature plugin.
 */
export interface ScreenContribution {
  /** Unique identifier for the screen contribution */
  readonly id: string;
  /** Human-readable title of the screen */
  readonly title: string;
  /** Route or navigation path associated with the screen */
  readonly route?: string;
  /** Optional icon name or identifier */
  readonly icon?: string;
  /** Relative display order */
  readonly order?: number;
  /** Optional component or render function */
  readonly component?: any;
  /** Arbitrary metadata */
  readonly metadata?: Record<string, unknown>;
}

/**
 * Command contribution provided by a feature plugin.
 */
export interface CommandContribution {
  /** Unique identifier for the command */
  readonly id: string;
  /** Human-readable title or label of the command */
  readonly title: string;
  /** Optional detailed description */
  readonly description?: string;
  /** Category under which this command appears (e.g. 'File', 'Edit', 'Collaboration') */
  readonly category?: string;
  /** Optional keybinding shortcut (e.g. 'Mod+K', 'Ctrl+Shift+P') */
  readonly keybinding?: string;
  /** Handler function invoked when command is executed */
  readonly handler?: (...args: any[]) => any | Promise<any>;
  /** Whether the command is currently enabled or a predicate function */
  readonly enabled?: boolean | ((...args: any[]) => boolean);
  /** Arbitrary metadata */
  readonly metadata?: Record<string, unknown>;
}

/**
 * Settings contribution provided by a feature plugin.
 */
export interface SettingsContribution {
  /** Unique identifier for the settings contribution */
  readonly id: string;
  /** Human-readable title of the settings group or field */
  readonly title: string;
  /** Settings section name */
  readonly section?: string;
  /** Optional description or help text */
  readonly description?: string;
  /** Relative display order */
  readonly order?: number;
  /** Optional component for rendering the settings view */
  readonly component?: any;
  /** Optional schema or definition of the settings values */
  readonly schema?: any;
  /** Default values */
  readonly defaultValues?: Record<string, unknown>;
  /** Arbitrary metadata */
  readonly metadata?: Record<string, unknown>;
}

/**
 * Navigation contribution provided by a feature plugin.
 */
export interface NavigationContribution {
  /** Unique identifier for the navigation item */
  readonly id: string;
  /** Navigation label displayed to the user */
  readonly label: string;
  /** Target navigation path or URL */
  readonly path: string;
  /** Optional icon name or identifier */
  readonly icon?: string;
  /** Relative display order in navigation menus */
  readonly order?: number;
  /** Optional badge text or counter */
  readonly badge?: string | number;
  /** Parent navigation item ID for nested menus */
  readonly parentId?: string;
  /** Arbitrary metadata */
  readonly metadata?: Record<string, unknown>;
}

/**
 * Lifecycle hooks for plugin activation and deactivation.
 */
export interface PluginLifecycleHooks<TContext = any, TServices = any> {
  /** Hook invoked when plugin is activated */
  readonly activate?: (context: TContext, services: TServices) => void | Promise<void>;
  /** Hook invoked when plugin is deactivated */
  readonly deactivate?: (context?: TContext) => void | Promise<void>;
}

/**
 * Aggregated contributions that a plugin can register.
 */
export interface PluginContributions<TContext = any, TServices = any>
  extends PluginLifecycleHooks<TContext, TServices> {
  readonly screens?: readonly ScreenContribution[];
  readonly commands?: readonly CommandContribution[];
  readonly settings?: readonly SettingsContribution[];
  readonly navigation?: readonly NavigationContribution[];
}

/**
 * Feature plugin descriptor contract.
 * Portable and framework-agnostic description of a capability plugin.
 */
export interface FeaturePluginDescriptor<TContext = any, TServices = any> {
  /** Unique identifier for the plugin (e.g. 'collaboration', 'analytics') */
  readonly id: string;
  /** Human-readable display name */
  readonly name: string;
  /** Semantic version of the plugin */
  readonly version: string;
  /** Optional description of plugin functionality */
  readonly description?: string;
  /** Required service names that must be provided by the host */
  readonly requiredServices?: readonly string[];
  /** Contributions provided by this plugin (screens, commands, settings, navigation, hooks) */
  readonly contributions?: PluginContributions<TContext, TServices>;
  /** Lifecycle hook invoked upon plugin activation */
  readonly activate?: (context: TContext, services: TServices) => void | Promise<void>;
  /** Lifecycle hook invoked upon plugin deactivation */
  readonly deactivate?: (context?: TContext) => void | Promise<void>;
}

/**
 * Supported contribution category types.
 */
export type ContributionType = "screens" | "commands" | "settings" | "navigation";

/**
 * Result of checking required services for a single plugin.
 */
export interface ServiceCheckResult {
  readonly valid: boolean;
  readonly missing: readonly string[];
}

/**
 * Result of checking required services across all registered plugins.
 */
export interface AllServicesCheckResult {
  readonly valid: boolean;
  readonly missingByPlugin: Readonly<Record<string, readonly string[]>>;
}
