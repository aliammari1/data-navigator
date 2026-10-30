import type {
  AllServicesCheckResult,
  CommandContribution,
  ContributionType,
  FeaturePluginDescriptor,
  NavigationContribution,
  ScreenContribution,
  ServiceCheckResult,
  SettingsContribution,
} from "./types.js";

/**
 * Registry managing feature plugin descriptors, contributions, and service dependencies.
 */
export class PluginRegistry {
  private readonly plugins = new Map<string, FeaturePluginDescriptor<any, any>>();

  /**
   * Registers a feature plugin descriptor.
   * Throws an error if the descriptor is invalid or if a plugin with the same ID is already registered.
   */
  register<TContext = any, TServices = any>(
    plugin: FeaturePluginDescriptor<TContext, TServices>,
  ): void {
    if (!plugin || typeof plugin !== "object") {
      throw new TypeError("Plugin descriptor must be an object");
    }
    if (!plugin.id || typeof plugin.id !== "string" || plugin.id.trim() === "") {
      throw new Error("Plugin descriptor must have a valid non-empty string id");
    }
    if (!plugin.name || typeof plugin.name !== "string" || plugin.name.trim() === "") {
      throw new Error(`Plugin "${plugin.id}" must have a valid non-empty string name`);
    }
    if (!plugin.version || typeof plugin.version !== "string" || plugin.version.trim() === "") {
      throw new Error(`Plugin "${plugin.id}" must have a valid non-empty string version`);
    }

    if (this.plugins.has(plugin.id)) {
      throw new Error(`Plugin with id "${plugin.id}" is already registered`);
    }

    this.plugins.set(plugin.id, plugin);
  }

  /**
   * Unregisters a plugin by ID.
   * Returns true if the plugin was removed, false if not found.
   */
  unregister(id: string): boolean {
    return this.plugins.delete(id);
  }

  /**
   * Checks whether a plugin with the given ID is registered.
   */
  hasPlugin(id: string): boolean {
    return this.plugins.has(id);
  }

  /**
   * Gets a registered plugin descriptor by ID.
   */
  getPlugin<TContext = any, TServices = any>(
    id: string,
  ): FeaturePluginDescriptor<TContext, TServices> | undefined {
    return this.plugins.get(id) as FeaturePluginDescriptor<TContext, TServices> | undefined;
  }

  /**
   * Gets all registered plugin descriptors.
   */
  getAllPlugins(): FeaturePluginDescriptor<any, any>[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Returns the count of registered plugins.
   */
  get size(): number {
    return this.plugins.size;
  }

  /**
   * Clears all registered plugins.
   */
  clear(): void {
    this.plugins.clear();
  }

  /**
   * Queries contributions of a specific type across all registered plugins.
   */
  getContributions(type: "screens"): ScreenContribution[];
  getContributions(type: "commands"): CommandContribution[];
  getContributions(type: "settings"): SettingsContribution[];
  getContributions(type: "navigation"): NavigationContribution[];
  getContributions<T = unknown>(type: ContributionType | string): T[];
  getContributions(type: ContributionType | string): unknown[] {
    const results: unknown[] = [];
    for (const plugin of this.plugins.values()) {
      const contributions = plugin.contributions as Record<string, unknown> | undefined;
      if (contributions && Array.isArray(contributions[type])) {
        results.push(...(contributions[type] as unknown[]));
      }
    }
    return results;
  }

  /**
   * Convenient getter for all screen contributions.
   */
  getScreens(): ScreenContribution[] {
    return this.getContributions("screens");
  }

  /**
   * Convenient getter for all command contributions.
   */
  getCommands(): CommandContribution[] {
    return this.getContributions("commands");
  }

  /**
   * Convenient getter for all settings contributions.
   */
  getSettings(): SettingsContribution[] {
    return this.getContributions("settings");
  }

  /**
   * Convenient getter for all navigation contributions.
   */
  getNavigation(): NavigationContribution[] {
    return this.getContributions("navigation");
  }

  /**
   * Checks required services for a specific plugin or across all plugins.
   */
  checkRequiredServices(
    availableServices: Iterable<string> | Record<string, unknown>,
  ): AllServicesCheckResult;
  checkRequiredServices(
    pluginOrId: string | FeaturePluginDescriptor,
    availableServices: Iterable<string> | Record<string, unknown>,
  ): ServiceCheckResult;
  checkRequiredServices(
    arg1: string | FeaturePluginDescriptor | Iterable<string> | Record<string, unknown>,
    arg2?: Iterable<string> | Record<string, unknown>,
  ): ServiceCheckResult | AllServicesCheckResult {
    if (arg2 !== undefined) {
      return this.checkPluginServices(arg1 as string | FeaturePluginDescriptor, arg2);
    }
    return this.checkAllServices(arg1 as Iterable<string> | Record<string, unknown>);
  }

  /**
   * Checks whether the required services for a specific plugin are met by availableServices.
   */
  checkPluginServices(
    pluginOrId: string | FeaturePluginDescriptor,
    availableServices: Iterable<string> | Record<string, unknown>,
  ): ServiceCheckResult {
    const plugin = typeof pluginOrId === "string" ? this.getPlugin(pluginOrId) : pluginOrId;
    if (!plugin) {
      throw new Error(`Plugin not found: ${String(pluginOrId)}`);
    }

    const available = this.normalizeAvailableServices(availableServices);
    const required = plugin.requiredServices ?? [];
    const missing = required.filter((svc) => !available.has(svc));

    return {
      valid: missing.length === 0,
      missing,
    };
  }

  /**
   * Checks required services for all registered plugins.
   */
  checkAllServices(
    availableServices: Iterable<string> | Record<string, unknown>,
  ): AllServicesCheckResult {
    const available = this.normalizeAvailableServices(availableServices);
    const missingByPlugin: Record<string, string[]> = {};
    let allValid = true;

    for (const [id, plugin] of this.plugins) {
      const required = plugin.requiredServices ?? [];
      const missing = required.filter((svc) => !available.has(svc));
      if (missing.length > 0) {
        allValid = false;
        missingByPlugin[id] = missing;
      }
    }

    return {
      valid: allValid,
      missingByPlugin,
    };
  }

  /**
   * Activates a plugin by ID or descriptor, passing context and services.
   * Invokes either `plugin.activate` or `plugin.contributions?.activate`.
   */
  async activatePlugin<TContext = any, TServices = any>(
    pluginOrId: string | FeaturePluginDescriptor<TContext, TServices>,
    context: TContext,
    services: TServices,
  ): Promise<void> {
    const plugin = typeof pluginOrId === "string" ? this.getPlugin(pluginOrId) : pluginOrId;
    if (!plugin) {
      throw new Error(`Plugin not found: ${String(pluginOrId)}`);
    }

    if (typeof plugin.activate === "function") {
      await plugin.activate(context, services);
    } else if (typeof plugin.contributions?.activate === "function") {
      await plugin.contributions.activate(context, services);
    }
  }

  /**
   * Deactivates a plugin by ID or descriptor.
   * Invokes either `plugin.deactivate` or `plugin.contributions?.deactivate`.
   */
  async deactivatePlugin<TContext = any>(
    pluginOrId: string | FeaturePluginDescriptor<TContext, any>,
    context?: TContext,
  ): Promise<void> {
    const plugin = typeof pluginOrId === "string" ? this.getPlugin(pluginOrId) : pluginOrId;
    if (!plugin) {
      throw new Error(`Plugin not found: ${String(pluginOrId)}`);
    }

    if (typeof plugin.deactivate === "function") {
      await plugin.deactivate(context);
    } else if (typeof plugin.contributions?.deactivate === "function") {
      await plugin.contributions.deactivate(context);
    }
  }

  private normalizeAvailableServices(
    availableServices: Iterable<string> | Record<string, unknown>,
  ): Set<string> {
    if (availableServices == null) {
      return new Set();
    }
    if (typeof availableServices === "object") {
      if (
        Symbol.iterator in availableServices &&
        typeof (availableServices as any)[Symbol.iterator] === "function"
      ) {
        return new Set(availableServices as Iterable<string>);
      }
      return new Set(Object.keys(availableServices));
    }
    return new Set();
  }
}

/**
 * Creates a new PluginRegistry instance.
 */
export function createPluginRegistry(): PluginRegistry {
  return new PluginRegistry();
}
