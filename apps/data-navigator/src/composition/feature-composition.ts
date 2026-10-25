import type {
  CommandContribution,
  FeaturePluginDescriptor,
  NavigationContribution,
  ScreenContribution,
  SettingsContribution,
} from "@dn/collaboration/plugin";

/**
 * Actionable error thrown when a feature plugin's required host services are missing.
 */
export class MissingServiceDependencyError extends Error {
  readonly pluginId: string;
  readonly missingServices: readonly string[];

  constructor(pluginId: string, missingServices: readonly string[]) {
    const list = missingServices.join(", ");
    super(
      `Cannot compose plugin "${pluginId}": missing required host service(s): [${list}]. ` +
        `Ensure that [${list}] are registered in host services before composition.`,
    );
    this.name = "MissingServiceDependencyError";
    this.pluginId = pluginId;
    this.missingServices = missingServices;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Composed navigation item with host metadata and originating plugin identifier.
 */
export interface ComposedNavigationItem extends NavigationContribution {
  /** Identifier of the plugin that contributed this navigation item */
  readonly pluginId: string;
  /** Display title alias for host navigation compatibility */
  readonly title: string;
  /** Navigation href alias for host router compatibility */
  readonly href: string;
}

/**
 * Composed command item with originating plugin identifier.
 */
export interface ComposedCommandItem extends CommandContribution {
  /** Identifier of the plugin that contributed this command */
  readonly pluginId: string;
}

/**
 * Composed screen contribution with originating plugin identifier.
 */
export interface ComposedScreenItem extends ScreenContribution {
  /** Identifier of the plugin that contributed this screen */
  readonly pluginId: string;
}

/**
 * Composed settings contribution with originating plugin identifier.
 */
export interface ComposedSettingsItem extends SettingsContribution {
  /** Identifier of the plugin that contributed this settings section */
  readonly pluginId: string;
}

/**
 * Aggregate result of composing feature plugins with bound host services.
 */
export interface ComposedFeatures<
  TServices extends Record<string, unknown> = Record<string, unknown>,
> {
  /** Registered feature plugins */
  readonly plugins: readonly FeaturePluginDescriptor[];
  /** Bound host services */
  readonly services: Readonly<TServices>;
  /** Derived and ordered navigation items */
  readonly navigation: readonly ComposedNavigationItem[];
  /** Derived commands available across features */
  readonly commands: readonly ComposedCommandItem[];
  /** Derived hosted screens */
  readonly screens: readonly ComposedScreenItem[];
  /** Derived settings sections */
  readonly settings: readonly ComposedSettingsItem[];
  /** Looks up a command by its unique ID */
  getCommand(id: string): ComposedCommandItem | undefined;
  /** Executes a command by ID with the given arguments */
  executeCommand(id: string, ...args: unknown[]): Promise<unknown>;
  /** Looks up a screen contribution by its unique ID */
  getScreen(id: string): ComposedScreenItem | undefined;
  /** Activates all registered plugins with context and bound services */
  activateAll<TContext = unknown>(context?: TContext): Promise<void>;
  /** Deactivates all registered plugins */
  deactivateAll<TContext = unknown>(context?: TContext): Promise<void>;
}

/**
 * Options for configuring the feature composition seam.
 */
export interface FeatureCompositionOptions<
  TServices extends Record<string, unknown> = Record<string, unknown>,
> {
  /** Initial plugins to register */
  plugins?: readonly FeaturePluginDescriptor[];
  /** Initial host services to bind */
  services?: TServices;
}

/**
 * Type-safe feature composition seam that:
 * 1. Accepts registered feature plugins (or plugin descriptors)
 * 2. Binds host services
 * 3. Catches missing service dependencies with actionable errors
 * 4. Derives unified navigation, commands, screens, and settings
 */
export class FeatureCompositionSeam<
  TServices extends Record<string, unknown> = Record<string, unknown>,
> {
  private readonly plugins = new Map<string, FeaturePluginDescriptor>();
  private readonly services: Record<string, unknown> = {};

  constructor(options?: FeatureCompositionOptions<TServices>) {
    if (options?.services) {
      this.bindServices(options.services);
    }
    if (options?.plugins) {
      this.registerPlugins(options.plugins);
    }
  }

  /**
   * Registers a single feature plugin descriptor.
   */
  registerPlugin(plugin: FeaturePluginDescriptor): this {
    if (!plugin || typeof plugin !== "object" || !plugin.id) {
      throw new TypeError("Plugin descriptor must be an object with a valid id");
    }
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Plugin with id "${plugin.id}" is already registered in composition seam`);
    }
    this.plugins.set(plugin.id, plugin);
    return this;
  }

  /**
   * Registers multiple feature plugin descriptors.
   */
  registerPlugins(plugins: Iterable<FeaturePluginDescriptor>): this {
    for (const plugin of plugins) {
      this.registerPlugin(plugin);
    }
    return this;
  }

  /**
   * Binds a named host service to the seam.
   */
  bindService<K extends string, V>(name: K, service: V): this {
    if (!name || typeof name !== "string") {
      throw new TypeError("Service name must be a non-empty string");
    }
    this.services[name] = service;
    return this;
  }

  /**
   * Binds a record of host services to the seam.
   */
  bindServices(services: Record<string, unknown>): this {
    if (!services || typeof services !== "object") {
      throw new TypeError("Services must be an object map");
    }
    Object.assign(this.services, services);
    return this;
  }

  /**
   * Returns a snapshot of currently bound host services.
   */
  getServices(): Readonly<Record<string, unknown>> {
    return { ...this.services };
  }

  /**
   * Returns all currently registered plugin descriptors.
   */
  getPlugins(): readonly FeaturePluginDescriptor[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Validates service dependencies without throwing.
   * Returns status and a record of missing services keyed by plugin ID.
   */
  validateDependencies(): { valid: boolean; missingByPlugin: Record<string, string[]> } {
    const missingByPlugin: Record<string, string[]> = {};
    let valid = true;

    for (const [id, plugin] of this.plugins) {
      const required = plugin.requiredServices ?? [];
      const missing = required.filter(
        (svc) => !(svc in this.services) || this.services[svc] === undefined,
      );
      if (missing.length > 0) {
        valid = false;
        missingByPlugin[id] = missing;
      }
    }

    return { valid, missingByPlugin };
  }

  /**
   * Composes all registered plugins with the bound host services.
   * Throws `MissingServiceDependencyError` if any plugin's required services are unmet.
   */
  compose(): ComposedFeatures<TServices> {
    // 1. Verify service dependencies
    for (const [id, plugin] of this.plugins) {
      const required = plugin.requiredServices ?? [];
      const missing = required.filter(
        (svc) => !(svc in this.services) || this.services[svc] === undefined,
      );
      if (missing.length > 0) {
        throw new MissingServiceDependencyError(id, missing);
      }
    }

    // 2. Derive navigation contributions
    const navigation: ComposedNavigationItem[] = [];
    // 3. Derive command contributions
    const commands: ComposedCommandItem[] = [];
    // 4. Derive screen contributions
    const screens: ComposedScreenItem[] = [];
    // 5. Derive settings contributions
    const settings: ComposedSettingsItem[] = [];

    const commandMap = new Map<string, ComposedCommandItem>();
    const screenMap = new Map<string, ComposedScreenItem>();

    for (const plugin of this.plugins.values()) {
      const contribs = plugin.contributions;
      if (!contribs) continue;

      if (Array.isArray(contribs.navigation)) {
        for (const nav of contribs.navigation) {
          navigation.push({
            ...nav,
            pluginId: plugin.id,
            title: nav.label,
            href: nav.path,
          });
        }
      }

      if (Array.isArray(contribs.commands)) {
        for (const cmd of contribs.commands) {
          const item: ComposedCommandItem = {
            ...cmd,
            pluginId: plugin.id,
          };
          commands.push(item);
          commandMap.set(cmd.id, item);
        }
      }

      if (Array.isArray(contribs.screens)) {
        for (const scr of contribs.screens) {
          const item: ComposedScreenItem = {
            ...scr,
            pluginId: plugin.id,
          };
          screens.push(item);
          screenMap.set(scr.id, item);
        }
      }

      if (Array.isArray(contribs.settings)) {
        for (const set of contribs.settings) {
          settings.push({
            ...set,
            pluginId: plugin.id,
          });
        }
      }
    }

    // Sort navigation by order ascending
    navigation.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
    // Sort screens by order ascending
    screens.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
    // Sort settings by order ascending
    settings.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

    const boundServices = { ...this.services } as TServices;
    const pluginList = Array.from(this.plugins.values());

    return {
      plugins: pluginList,
      services: boundServices,
      navigation,
      commands,
      screens,
      settings,
      getCommand: (id: string) => commandMap.get(id),
      executeCommand: async (id: string, ...args: unknown[]) => {
        const cmd = commandMap.get(id);
        if (!cmd) {
          throw new Error(`Command "${id}" not found among composed feature contributions`);
        }
        if (typeof cmd.handler !== "function") {
          throw new Error(`Command "${id}" has no executable handler registered`);
        }
        return await cmd.handler(...args);
      },
      getScreen: (id: string) => screenMap.get(id),
      activateAll: async <TContext = unknown>(context?: TContext) => {
        for (const plugin of pluginList) {
          if (typeof plugin.activate === "function") {
            await plugin.activate(context, boundServices);
          } else if (typeof plugin.contributions?.activate === "function") {
            await plugin.contributions.activate(context, boundServices);
          }
        }
      },
      deactivateAll: async <TContext = unknown>(context?: TContext) => {
        for (const plugin of pluginList) {
          if (typeof plugin.deactivate === "function") {
            await plugin.deactivate(context);
          } else if (typeof plugin.contributions?.deactivate === "function") {
            await plugin.contributions.deactivate(context);
          }
        }
      },
    };
  }
}

/**
 * Factory creating a new `FeatureCompositionSeam` instance.
 */
export function createFeatureComposition<
  TServices extends Record<string, unknown> = Record<string, unknown>,
>(options?: FeatureCompositionOptions<TServices>): FeatureCompositionSeam<TServices> {
  return new FeatureCompositionSeam<TServices>(options);
}

/**
 * Functional shortcut to compose an array of plugins directly with host services.
 */
export function composeFeatures<
  TServices extends Record<string, unknown> = Record<string, unknown>,
>(plugins: Iterable<FeaturePluginDescriptor>, services: TServices): ComposedFeatures<TServices> {
  return new FeatureCompositionSeam<TServices>({
    plugins: Array.from(plugins),
    services,
  }).compose();
}
