# Data Navigator Platform Monorepo

## Architecture Overview

Data Navigator is organized as a Next Forge-style monorepo using pnpm workspaces, Turborepo, Biome, and tsdown. The repository separates products into `apps/`, reusable capabilities and foundations into `packages/`, and shared configuration and verification into `tooling/`.

```text
apps/
  data-navigator/          # Primary desktop product host (Next.js 16 + Electron 39)
    src/app/              # Next.js App Router routes and page adapters
    src/composition/      # Feature plugin composition seam and service registration
    electron/             # Electron main process, window management, validated IPC
    scripts/              # Standalone server preparation and packaging scripts
  collaboration/          # Standalone reference consumer (@dn/app-collaboration-demo)
    src/                  # Independent React consumer with in-memory service adapters
    tests/                # Standalone proof tests asserting zero desktop/Electron imports
  storybook/              # Component and feature workshop

packages/
  plugin-sdk/             # Zero-dependency plugin contracts, contribution types, and registry
  core/                   # Portable shared formatting, utilities, and dataset contracts
  ui/                     # Shared design system: components, tokens, Tailwind CSS, icons
  data/                   # Portable analytical result coercion and data transformations
  collaboration/          # Portable collaboration feature (headless domain, React UI, plugin descriptor)
  data-engine/            # Engine contracts and analytical query interfaces
  ai-engine/              # Offline and cloud AI provider contracts and validation
  storage/                # Storage contracts and persistence adapters
  electron-bridge/        # Typed portable IPC protocol and client bridge

tooling/
  typescript/             # Shared TypeScript configuration policies
  tests/                  # Workspace generator and external portability verification test suites
```

### Application Hosts

1. **`apps/data-navigator`** (`@dn/data-navigator`):
   - The primary desktop application combining Next.js 16 App Router and Electron 39.
   - Hosts the runtime composition seam (`src/composition/`), mounting feature plugins into host navigation, launcher menus, settings, and dashboard routes.
   - Manages standalone build staging (`prepare-standalone.mjs`) and native packaging (`electron-builder.config.ts`), supporting both root-traced and app-local standalone server paths.

2. **`apps/collaboration`** (`@dn/app-collaboration-demo`):
   - A standalone, minimal proof application demonstrating external portability.
   - Directly consumes `@dn/collaboration`, `@dn/ui`, and `@dn/core` without importing any code from `apps/data-navigator` or Electron.
   - Employs in-memory adapters for the `CollaborationServices` contract, proving zero runtime lock-in to desktop infrastructure.

3. **`apps/storybook`**:
   - Isolated design system and component showcase.

---

## Portable Feature Plugin Architecture

Data Navigator features are structured as independent capability plugins that can be copied or published to new repositories without monorepo lock-in.

### Design Principles

- **Zero Cross-Feature Imports**: Feature packages cannot import private code or types from other feature packages. Inter-feature integration occurs exclusively in the application host via composition.
- **Inversion of Control (IoC)**: Features declare pure service contracts (e.g., `CollaborationServices`). Implementations (LAN Bonjour, WebSockets, SQLite, or in-memory) are provided by the consuming host at runtime.
- **Zero Framework Lock-in**: The `@dn/plugin-sdk` package is completely zero-dependency, containing no runtime dependencies on React, Next.js, or Electron.
- **Subpath Exports**: Portable capability packages provide clean entry point separation:
  - `@dn/<feature>`: Headless domain logic, types, and contracts (Node, browser, or server runtime).
  - `@dn/<feature>/react`: Client React components, hooks, and UI widgets (preserves `'use client'` directives).
  - `@dn/<feature>/plugin`: Optional typed descriptor and contribution factory for host integration.
- **Dual ESM/CJS Compilation**: Built with `tsdown` producing clean `.mjs` and `.cjs` bundles with matching `.d.ts` declaration maps.

### `@dn/plugin-sdk` Foundation Package

The `@dn/plugin-sdk` package (`packages/plugin-sdk`) provides the core contracts for extensible feature integration:

- **`FeaturePluginDescriptor<TContext, TServices>`**: Standard descriptor declaring plugin ID, semantic version, required host services, contribution mappings, and optional activation/deactivation lifecycle hooks.
- **Contribution Interfaces**:
  - `ScreenContribution`: Contributes views, routes, badges, and renderable components.
  - `CommandContribution`: Contributes palette commands, shortcuts, categories, and execution handlers.
  - `SettingsContribution`: Contributes configuration sections, schemas, and setting editors.
  - `NavigationContribution`: Contributes sidebar and menu navigation items with hierarchical ordering.
- **`PluginRegistry`**: In-memory registry for plugin discovery, duplicate detection, dependency validation, and lifecycle management.

### Host Composition Seam

The desktop host integrates features through a dedicated composition layer (`apps/data-navigator/src/composition`):

- **`composeFeaturePlugins(plugins, options)`**: Composes multiple `FeaturePluginDescriptor` instances into a unified `ComposedFeatureRegistry`.
- **Dependency Validation**: Validates that all `requiredServices` declared by registered plugins exist in the host's service container. Throws an actionable `MissingServiceDependencyError` if any service is unfulfilled.
- **Contribution Aggregation**: Produces unified collections of navigation links, commands, settings panels, and screen registries.
- **Graceful Enablement/Disablement**: Allows features to be toggled on or omitted at configuration time without broken routes, memory leaks, or runtime crashes.

---

## External Consumer Portability

Features are designed for complete extraction to external repositories:

1. **Package Tarball Reuse (`pnpm pack`)**:
   - Tarballs generated from capability packages contain dual ESM/CJS builds and TypeScript declarations.
   - External projects can install these tarballs with standard package managers. Pnpm catalog and workspace protocol references are completely rewritten during packaging.
2. **Source Code Extraction**:
   - Source code directories can be copied directly to external repositories along with their declared package dependencies.
3. **Verification**:
   - `tooling/tests/external-portability.test.mjs` tests package isolation, workspace protocol cleanup, and runtime independence in temporary consumer projects.
   - `apps/collaboration/tests/standalone-proof.test.mjs` verifies that reference applications build and execute with zero monorepo leakage.

---

## Verified Developer Commands

The monorepo orchestration provides verified commands for continuous integration and local development:

| Command | Purpose | Verification Details |
|---|---|---|
| `pnpm check` | **Comprehensive Repository Verification** | Executes workspace boundary validation (`check:workspaces`), static analysis (`check:static`), and all test suites across apps and packages. |
| `pnpm build:packages` | **Package Build Pipeline** | Builds all packages under `packages/*` in topological dependency order using Turbo and tsdown (`turbo run build --filter=./packages/*`). |
| `pnpm test:packages` | **Package Unit Tests** | Executes Vitest unit tests across all libraries in `packages/*` (`turbo run test --filter=./packages/*`). |
| `pnpm typecheck` | **Global Typechecking** | Runs `tsc --noEmit` across all applications, libraries, and tooling (`turbo run typecheck`). |
| `pnpm check:workspaces` | **Workspace Boundaries** | Enforces Turbo boundaries (`turbo boundaries`) and runs workspace generator validation. |
| `pnpm check:static` | **Lint & Static Analysis** | Runs Biome linting and global TypeScript typechecking (`pnpm run lint && pnpm run typecheck`). |
| `pnpm dev` | **Local Development** | Concurrently runs library watchers and application development servers. |
| `pnpm package:gen` | **Package Scaffolding** | Generates new portable, browser, or native packages using pinned local `@turbo/gen` templates. |

### Application-Specific Commands

- `pnpm dev:app`: Starts Next.js development server for `apps/data-navigator`.
- `pnpm build:app`: Compiles Next.js standalone application and Electron main processes.
- `pnpm test:app`: Runs unit and integration test suites for `apps/data-navigator`.
- `pnpm typecheck:app`: Typechecks the `apps/data-navigator` workspace.
- `pnpm desktop:build`: Packages the desktop distribution via `electron-builder`.

---

## Current Status and Roadmap

- **Completed**:
  - Stage 0: Preserved and baselined existing codebase.
  - Stage 1: Finished workspace orchestration, CI workflows, and boundary enforcement.
  - Stage 2: Stabilized foundation packages (`@dn/core`, `@dn/ui`, `@dn/data`, `@dn/plugin-sdk`).
  - Stage 3: Extracted `@dn/collaboration` as first portable capability with standalone proof consumer (`apps/collaboration`).
  - Stage 4: Introduced `@dn/plugin-sdk` contract and `apps/data-navigator/src/composition` host seam.
  - Stage 6 (Pilot): Verified external consumer portability with tarball packing and source-copy test fixtures.
  - Stage 7 (Packaging & Docs): Adapted standalone staging resolution and synchronized monorepo documentation.
- **Next Steps (Stage 5)**:
  - Extract remaining features in dependency order: `@dn/settings`, `@dn/data-catalog`, `@dn/data-import`, `@dn/analytics`, `@dn/visualization`, `@dn/ai-assistant`, `@dn/telecom`, and `@dn/desktop-shell`.
