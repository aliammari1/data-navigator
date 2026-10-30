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

Storybook configuration currently lives in the product application.

---

## Portable Feature Plugin Architecture

The migration aims to make selected capabilities independently reusable. Package extraction and production adoption are incomplete; see the [package ownership inventory](architecture/package-ownership.md) for current status and limits.

### Design Principles

- **Zero Cross-Feature Imports**: Feature packages cannot import private code or types from other feature packages. Inter-feature integration occurs exclusively in the application host via composition.
- **Inversion of Control (IoC)**: Features declare pure service contracts (e.g., `CollaborationServices`). Implementations (LAN Bonjour, WebSockets, SQLite, or in-memory) are provided by the consuming host at runtime.
- **Zero Framework Lock-in**: The `@dn/plugin-sdk` package is completely zero-dependency, containing no runtime dependencies on React, Next.js, or Electron.
- **Public exports**: Each package manifest defines its supported entry points; several feature packages expose `./plugin`. Do not assume every package has separate headless and React entry points.
- **Compilation**: Packages use `tsdown` to build their declared module formats and TypeScript declarations. Consumer compatibility must be verified per package.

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

- **`createFeatureComposition`**: Builds the host composition seam from registered plugin descriptors and services.
- **Dependency Validation**: Validates that all `requiredServices` declared by registered plugins exist in the host's service container. Throws an actionable `MissingServiceDependencyError` if any service is unfulfilled.
- **Contribution Aggregation**: Produces unified collections of navigation links, commands, settings panels, and screen registries.
- **Enablement/Disablement**: The host gates several routes and UI surfaces by plugin availability. Production parity and lifecycle behavior still require feature-specific verification.

---

## External Consumer Portability

Selected packages have detached-consumer tests; these do not establish production feature parity or independent reuse for every package:

1. **Package Tarball Reuse (`pnpm pack`)**:
   - Tarballs generated from capability packages contain dual ESM/CJS builds and TypeScript declarations.
   - External projects can install these tarballs with standard package managers. Pnpm catalog and workspace protocol references are completely rewritten during packaging.
2. **Source Code Extraction**:
   - Source-copy tests explore the package closure; each claimed copy path still needs a detached build and typecheck.
3. **Verification**:
   - `tooling/tests/external-portability.test.mjs` tests package isolation, workspace protocol cleanup, and runtime independence in temporary consumer projects.

---

## Verified Developer Commands

The monorepo orchestration provides verified commands for continuous integration and local development:

| Command | Purpose | Verification Details |
|---|---|---|
| `pnpm check` | **Repository checks** | Runs workspace, static, architecture, dependency and workspace test checks. Portability and installed desktop checks are separate. |
| `pnpm build:packages` | **Package Build Pipeline** | Builds all packages under `packages/*` in topological dependency order using Turbo and tsdown (`turbo run build --filter=./packages/*`). |
| `pnpm test:packages` | **Package Unit Tests** | Executes Vitest unit tests across all libraries in `packages/*` (`turbo run test --filter=./packages/*`). |
| `pnpm typecheck` | **Global Typechecking** | Runs `tsc --noEmit` across all applications, libraries, and tooling (`turbo run typecheck`). |
| `pnpm check:workspaces` | **Workspace Boundaries** | Runs Turbo boundaries, generator checks and source-boundary fixtures. |
| `pnpm check:portability` | **Detached package consumer** | Fresh-builds and packs selected packages, then exercises a detached consumer. |
| `pnpm check:static` | **Lint & Static Analysis** | Runs Biome linting and global TypeScript typechecking (`pnpm run lint && pnpm run typecheck`). |
| `pnpm dev` | **Local Development** | Concurrently runs library watchers and application development servers. |
| `pnpm package:gen` | **Package Scaffolding** | Generates new portable, browser, or native packages using pinned local `@turbo/gen` templates. |

### Application-Specific Commands

- `pnpm dev:app`: Starts the Next.js and Electron development processes.
- `pnpm build:app`: Builds workers and the Next.js application.
- `pnpm test:app`: Runs unit and integration test suites for `apps/data-navigator`.
- `pnpm typecheck:app`: Typechecks the `apps/data-navigator` workspace.
- `pnpm desktop:build`: Builds and stages the desktop application; `pnpm package` invokes electron-builder.

---

## Current Status and Roadmap

Workspace orchestration, initial package extractions, a plugin SDK, and host composition are in place. The migration is **not complete**: production feature parity, fully independent package consumption, release automation, and installed desktop artifacts still require work and verification. Use the [package ownership inventory](architecture/package-ownership.md) as the current source of package status; the older migration plans record historical decisions and findings.
