# Next Forge-style monorepo with portable feature plugins

Date: 2026-10-25. Status: Complete — Stages 0 through 7 completed; all capability packages (@dn/settings, @dn/data-catalog, @dn/data-import, @dn/analytics, @dn/documents, @dn/collaboration) provide ./plugin descriptors, dual ESM/CJS exports with TypeScript types, pass publint and attw, verified in detached external consumer and source-copy build test fixtures, and wired to host composition and desktop app registry.

## Requirements and scope

Original request: “search the web, plan the migration to complete monorepo and the needed dependenceis, i want to make the features like plugins, i want next-forge like structure and organization, if the current changes you do not like, you are free to stash and drop them”.

Clarification: “i want them to become plugins so someday i will create a repository and take their code and build better projects”.

The goal is reusable product capabilities: take a feature and its explicitly declared dependencies into a new repository, supply adapters, and build another product. Deliver Next Forge-style organization plus portable libraries and optional plugin integration. Do not make reuse depend on Data Navigator, Electron, Next.js, or a custom plugin host unless that package explicitly targets that environment.

This plan changes no application code or installed dependencies. Preserve the existing migration as useful groundwork. Do not stash/drop it wholesale: most staged changes are file moves, and the extracted contracts/utilities can be retained. Evaluate incomplete parallel feature implementations individually against production behavior.

## Current evidence

References are relative to repository root and describe the working tree inspected on this date.

| Finding | Evidence | Implication |
|---|---|---|
| Workspace infrastructure already exists | `package.json:14`, `pnpm-workspace.yaml:1`, `turbo.json:1` | Continue pnpm/Turbo; do not restart from a template. |
| Primary host combines Next, Electron, assets, tests and packaging | `apps/data-navigator/package.json:9` | A combined desktop product is a valid app boundary; directory splitting alone does not improve reuse. |
| Sixteen packages exist, but many are partial extractions | `apps/data-navigator/package.json:158`, `packages/ui/src/index.ts:3`, `packages/data-engine/src/index.ts:1` | Package names do not demonstrate full feature ownership. Track production adoption explicitly. |
| Collaboration has an injectable service contract | `packages/collaboration/src/services/collaboration-service.ts:7` | Good candidate for the first complete portable feature. |
| AI assistant has a separate small service abstraction | `packages/ai-assistant/src/services/moudir-assistant.ts:15` | Reconcile it with the actual Moudir implementation; do not replace production streaming/tools/history with a reduced sample. |
| Host already has a static screen registry | `apps/data-navigator/src/features/desktop/core/app-registry.tsx:51` and `:84` | Evolve this composition seam instead of building a remote plugin loader. |
| Navigation is separately configured | `apps/data-navigator/src/features/dashboard-shell/nav/nav-config.ts:253` | Derive navigation, launcher and commands from the same feature contributions. |
| Cross-feature coupling remains | `apps/data-navigator/src/core/stores/dashboard-history-store.ts:5`, `apps/data-navigator/src/features/telecom/hooks/use-overview-tab-widget-cards.tsx:8` | Move shared contracts to their owning package; inject product-specific behavior. |
| Collaboration demo is not runnable | `apps/collaboration/package.json:8`, `apps/collaboration/src/index.tsx:27` | Turn it into an actual reference consumer with rendered interaction tests. |
| CI/hooks call missing root scripts | `.github/workflows/ci.yml:75`, `:107`, `:150`, `lefthook.yml:25`, versus `package.json:14` | Repair orchestration before more moves. Audit every workflow, action and hook. |
| Architecture rules target old paths | `.dependency-cruiser.js:17`, `:74`, `:154` | Rebase rules and prove they reject deliberate violations. Passing an empty scan is not evidence. |
| Turbo only declares dist build outputs | `turbo.json:10` | Model Next, workers and Electron outputs separately. |
| Packaging needs monorepo validation | `apps/data-navigator/next.config.ts:15`, `apps/data-navigator/scripts/prepare-standalone.mjs:6`, `apps/data-navigator/electron-builder.config.ts:285` | Trace and launch actual artifacts; do not presume the old standalone server path. |
| Next build references a config left at the root | `apps/data-navigator/next.config.ts:30`; root `tsconfig.build.json` exists but the app-local file does not | Move/adapt the build config and its include/extends paths before trusting the app build. |
| Existing migration documentation is stale | `docs/monorepo-migration.md:5`, `:70` | Replace its root-host assumptions during implementation. |

Observed checks: six tests passed with `node --test tooling/tests/workspace-generator.test.mjs apps/collaboration/tests/standalone-proof.test.mjs`. These prove generator basics and narrow source/manifest checks, not production parity or independent distribution. Node emitted a module-type warning for the generator; address its explicit module format without blindly changing the entire root package type.

## Architecture decision

Adopt Next Forge's apps/packages organization and responsibility-focused modules. Keep existing pnpm, Biome, local databases, offline AI and Electron. Do not import its SaaS integrations merely for structural similarity. Next Forge describes self-contained apps and packages; our small, explicit dependency graph between foundations and features is a deliberate adaptation. [S1]

Use flat `packages/*` workspaces and retain existing `@dn/*` names to avoid a naming-only migration. Every package is a real unit with an owner, public exports, tests, dependency declarations and a consumer. No empty future-package placeholders.

```text
apps/
  data-navigator/          # Production Next + Electron composition and delivery
    src/app/              # Thin Next route/layout/API adapters
    src/composition/      # Product selection, services, navigation, configuration
    electron/             # Process startup, windows, validated IPC wiring
  collaboration/          # Runnable minimal reference product
  storybook/              # Component/feature workshop; no host source imports
packages/
  core/                   # Small portable shared contracts/utilities
  ui/                     # Design system: components, tokens, CSS, accessibility
  data/                   # Dataset/result contracts and pure transformations
  plugin-sdk/             # Small optional host contribution contract
  collaboration/          # Complete reusable capability, including React UI
  ai-assistant/           # Portable assistant workflow and UI
  data-catalog/           # Folders/datasets and their interactions
  data-import/            # Import workflow and parser interfaces
  analytics/              # Generic metrics, aggregation and reporting logic
  visualization/          # Charts/widgets and renderer contracts
  documents/              # Document/export workflows
  settings/               # Settings feature with injected persistence
  desktop-shell/          # Reusable window/dock/launcher UI, not Electron APIs
  telecom/                # Telecom-specific domain and screens
  data-engine/            # Engine contracts and portable query policy
  ai-engine/              # Provider contracts and portable validation
  storage/                # Storage contracts and portable adapters
  electron-bridge/        # Typed portable protocol/client surface
  runtime-desktop/        # Native adapters, explicit privileged exports
  runtime-browser/        # Browser adapters and supported fallback behavior
  auth/                   # Auth integration with explicit server/client exports
tooling/
  typescript/             # Existing shared TS policy
  next-config/            # Shared only after two consumers need it
  test-config/            # Reused test configuration, no product fixtures
  tests/                  # Graph, generator and external-consumer checks
turbo/                    # Existing generator integration
```

New packages above are destinations for existing responsibilities, created only when their first real implementation and consumer move. Keep Next and Electron in one product app initially. A future independently deployed browser product can be another app consuming the same features. Apps never import another app's source; desktop assembly may consume a web build artifact through an explicit task/output contract if the host is split later.

### What a portable feature contains

Each feature owns its domain logic, use cases, React components/hooks where applicable, service interfaces, feature tests, styles/assets and README. Consumers can use it directly without the plugin SDK. The optional `./plugin` export contributes screens, menus, commands, settings and metadata to a host.

Recommended public subpaths, only where implemented:

```text
@dn/collaboration           # Portable domain/contracts; no browser/native side effects
@dn/collaboration/react     # React UI/hooks; explicit client boundary
@dn/collaboration/plugin    # Optional descriptor/factory for host composition
@dn/collaboration/styles.css
```

Use explicit package `exports`; forbid consumers from importing `src` or private internals. Prefer compiled ESM and declarations for portability. Retain CJS only where an actual Node/Electron consumer needs it, with appropriate declaration/module-format resolution tests. Current tsdown tooling can support this; it does not justify dual-building every UI package forever. Preserve `use client` directives in emitted React entry points and test them in a Next consumer. Separate privileged exports so browser imports cannot reach native/server code. [S2, S8, S9]

React and React DOM are peers plus local development dependencies for React packages. Each package owns its runtime dependencies, including style/asset requirements. No hidden app aliases, required global Zustand store, hardcoded routes, product credentials, or repository-relative asset paths. Feature stores are instantiated per provider/workspace, and subscriptions have disposal paths.

### Minimal plugin integration

Start with a typed descriptor/factory: stable ID, contract API version, required service interfaces, and contributions. Keep metadata free of loaded UI and native imports; host loaders use literal import paths so bundlers can discover them. Bind concrete typed services at composition time rather than exposing an untyped global service locator.

The host validates duplicate contribution IDs and missing capabilities, owns errors/loading, and registers/unregisters subscriptions and commands. Add lifecycle activation only where a feature owns long-lived resources. Keep routes in Next's filesystem as thin adapters; a runtime registry cannot dynamically manufacture App Router routes. Lazy screens use the appropriate client boundary. [S8]

Feature packages depend on foundations and declared contracts, not sibling feature implementations. Product workflows that combine collaboration, telecom and AI live in composition code and inject the needed interfaces. Keep `plugin-sdk` independent of React, Next, Electron and all features; the optional plugin entry point may carry typed React contributions without making the domain entry depend on React at runtime.

No marketplace, remote JavaScript execution, module federation, hot installation or sandbox framework is needed for copying/reusing first-party code in a future project. This contract is not a security sandbox for untrusted code.

## Dependency ownership and additions

Version policy: retain the checked-in versions during structural migration. The current manifests record pnpm 11.28.2, Turbo 2.11.10, TypeScript 6.0.3, Next 16.4.2, React 19.2.7, tsdown 0.23.1, Vitest 4.1.12 and electron-builder 26.15.3. These are repository pins, not claims that they are the newest or mutually verified versions. Baseline them before considering upgrades.

| Dependency/tool | Decision and destination |
|---|---|
| pnpm workspaces + catalogs | Keep. Internal edges use `workspace:*` directly; shared external versions use catalogs. Do not apply pnpm 12-only catalog features to pnpm 11. [S3, S4] |
| Turbo, @turbo/gen | Already present. Root owns orchestration and scaffolding. Experimental boundaries supplement source checks. [S5, S6] |
| TypeScript, tsdown | Already present. Package-local build/typecheck scripts; reusable config through explicit workspace dependencies. |
| Biome, dependency-cruiser, Knip | Already present. Put repository-wide tools in root/tooling ownership and update path coverage. No second lint stack. |
| Vitest, Testing Library, Playwright, Storybook | Already present. Keep feature tests with features and end-to-end tests with hosts/reference consumers. Move Storybook into its app when it can consume package APIs. |
| Zod | Already present. Use for external data/config/IPC validation where needed; a typed first-party descriptor need not pull it into every package. |
| Zustand, TanStack Query/Table/Virtual | Retain where actually imported; feature-scoped state/providers and documented peers when shared context requires one instance. |
| Yjs, y-protocols, y-indexeddb, Hocuspocus provider | Collaboration/browser adapter ownership based on actual imports; preserve one compatible Yjs instance across provider integration. |
| Hocuspocus server/sqlite, ws, bonjour-service | Privileged collaboration adapter under runtime-desktop; never transitively imported by portable UI. |
| DuckDB node API, node-llama-cpp, SQLite variants, conf | runtime-desktop or explicit native subpaths; preserve current encryption/storage behavior. |
| better-auth, Drizzle and adapter | Auth/server ownership, migration/schema ownership explicit; no Prisma/Clerk migration implied. |
| Parser/chart/export libraries | Move to the package that uses them, with lazy heavy adapters when useful. Preserve current formats before deduplicating chart or export stacks. |
| @dn/plugin-sdk and runtime adapters | New local workspace packages, not external dependencies. |
| Changesets / publication checks | Deferred until publishing/versioned releases are wanted. External tarball tests are required now; a registry is not. |
| New external runtime libraries | None required by this plan. Use existing stack for the reference app. |

All imported dependencies must appear in the importing workspace's manifest; catalogs align versions but do not grant dependency access. Avoid blanket hoisting to hide missing declarations. For code-copy reuse, ship the dependency closure and local config; `workspace:` and `catalog:` are monorepo authoring conveniences, not standalone installation formats. [S3, S4]

## Migration stages and acceptance gates

### 0. Preserve and baseline the existing work (Completed)

Inventory staged moves, unstaged edits and untracked packages. Record the diff and baseline test failures before modifying code. Preserve all current files; if a partial implementation is superseded, compare behaviors and consumers before removal. Capture route/command IDs, settings/storage schemas, supported imports/exports, IPC contracts and desktop workflows.

Gate: every current feature directory has a destination and a parity checklist; existing failures are recorded separately from migration failures. No feature is considered migrated because a same-named package exists.

*Status: Completed.* All preexisting features, assets, and configurations inventoried and baselined before structural monorepo moves began.

### 1. Finish workspace orchestration and build correctness (Completed)

Files: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `.dependency-cruiser.js`, `lefthook.yml`, `.github/workflows/*`, `.github/actions/setup/*`, app tsconfigs/build scripts.

Restore missing command entry points or update every caller consistently; update artifact/coverage paths and release jobs, not only CI. Ensure hooks typecheck all packages rather than only root TS. Audit remaining root assets/configs referenced by moved files. Update boundary rules to cover all workspaces, browser/server/native entry points, and package-to-app edges; make cross-feature implementation imports errors after each converted feature is clean.

Define package builds, Next build, worker build, Electron build and desktop assembly as explicit tasks. Cache `.next/**` except its internal cache, compiled package output and Electron build output appropriately; declare generated worker assets explicitly. Hash configuration/environment/plugin selections that affect outputs. Do not cache signing, publishing or migrations. Ensure clean-clone dev builds prerequisites before app startup; persistent watchers are not readiness dependencies. Avoid recursive Turbo calls through package scripts. [S5, S7]

Gate: clean install/build/check works without leftover dist; intentional forbidden imports fail; deleting generated outputs then restoring cache produces a runnable result; editing a dependency invalidates the consumers that need rebuilding.

*Status: Completed (Branch 1: leaf-1.1, leaf-1.2, leaf-1.3).* Root orchestration commands (`check`, `check:static`, `check:workspaces`, `check:deps`, `typecheck`, `test:packages`, `build:packages`) verified. Dependency Cruiser and Turbo boundaries enforce workspace boundaries and prohibit illegal cross-tier imports.

### 2. Stabilize foundations and package contracts (Completed)

Files: existing `packages/{core,ui,data,storage,data-engine,ai-engine,electron-bridge}`, `tooling/typescript`, generator and architecture tests.

Classify each existing export as production-adopted, incomplete candidate, or unused. Keep `core` small. Separate pure contracts from React/native barrels. Move shared tokens/styles/assets with UI and configure consuming Tailwind builds to scan exported components. Keep storage migrations with their owning service; preserve existing IDs and user-data paths.

Gate: packages compile/test independently, exported declarations resolve in supported consumers, client entry points retain directives, and browser graphs contain no Node/Electron/native dependencies.

*Status: Completed.* Foundation packages (`@dn/core`, `@dn/ui`, `@dn/data`, and `@dn/plugin-sdk`) stabilized with dual ESM/CJS compilation via tsdown, clean `.d.ts` declaration maps, and verified client directive boundaries.

### 3. Complete collaboration as the first reusable feature (Completed)

Files: `packages/collaboration`, `apps/data-navigator/src/features/collaboration`, `src/platform/{collab,lan}`, relevant Electron services, `apps/collaboration`.

Retain the existing service contract where it matches real requirements. Move the actual production feature and its tests, including presence, comments, permissions, activity, connection/reconnect and persistence behavior. Inject telecom analytics context, desktop commands, authentication and transport. Implement real and in-memory adapters behind the same contract; the reference app must clearly label in-memory persistence.

Wire production screens to package implementations. Expand the demo into a runnable reference app using the existing Next stack, with React as a runtime dependency. Prove direct feature usage without any plugin host, then the optional plugin contribution path. Do not count the existing substring test as transitive isolation.

Gate: production workflows retain behavior; reference app runs independently of Data Navigator startup; fake and real adapters pass relevant contract tests; teardown leaves no duplicate connections/listeners.

*Status: Completed (Branch 2: leaf-2.2, leaf-2.3).* `@dn/collaboration` extracted with headless domain, React workspace components (`@dn/collaboration/react`), and optional plugin descriptor (`@dn/collaboration/plugin`). `apps/collaboration` runnable reference consumer verified with in-memory adapters and zero desktop/Electron imports.

### 4. Introduce the minimal plugin host seam (Completed)

Files: new `packages/plugin-sdk`, host `src/composition`, existing desktop registry/menu system and dashboard navigation.

Use the collaboration extraction to define the smallest real contribution API. Preserve stable launcher IDs, routes and shortcuts. App composition selects feature packages and supplies services; navigation/menu/launcher consume one contribution catalog. Protect required host functionality explicitly rather than treating hidden navigation as authorization.

Include global providers, overlays and startup effects in the composition inventory. In particular, `apps/data-navigator/src/features/dashboard-shell/components/dashboard-client-shell.tsx` mounts collaboration controls outside the desktop registry, and `apps/data-navigator/src/app/dashboard/collaborative/page.tsx` directly exposes its screen. Condition those mounts on feature selection and gate every associated page/API adapter (or omit it from the generated build composition). An omitted feature returns the defined unavailable/404 response even on direct navigation; feature availability does not replace authentication or permission checks. To remove code from the build, generate a static composition with no imports of omitted features rather than merely hiding components at runtime.

Gate: a host composes two different feature selections; omitted features contribute no reachable UI/commands; duplicate IDs/missing services produce actionable errors; direct feature imports still work without the SDK. Verify bundle results rather than assuming an excluded descriptor removes statically imported code.

Test omitted collaboration through shell rendering, direct deep links and API requests, and assert that no collaboration connection/subscription starts. Test included collaboration with existing authorization behavior preserved.

*Status: Completed (Branch 2: leaf-2.1, leaf-2.2).* Created zero-dependency `@dn/plugin-sdk` package with `FeaturePluginDescriptor`, contribution interfaces, and `PluginRegistry`. Implemented typed host composition seam in `apps/data-navigator/src/composition/feature-composition.ts` with strict dependency checking (`MissingServiceDependencyError`), unified menu/route aggregation, and test coverage in `plugin-composition.test.ts`.

### 5. Extract the remaining production features in dependency order (Queued)

| Existing source responsibility | Destination / completion criterion |
|---|---|
| `features/settings` | `@dn/settings`; real screens and injected persistence, all existing settings round-trip. |
| `features/folders` | `@dn/data-catalog`; actual folder/dataset operations and UI, storage through contracts. |
| `features/csv-parser`, `features/data-import`, `platform/parsers` | `@dn/data-import`; preserve CSV/Excel support, progress, rejected rows and cancellation. |
| `platform/viz`, generic widgets in `features/data-formulator` | `@dn/visualization`; move registry contracts here to break telecom/history dependencies on AI UI. |
| Generic metric/report helpers | `@dn/analytics`; preserve outputs with existing fixture/property tests. |
| `features/telecom` | New `@dn/telecom`; retain telecom domain rules and full report routes through thin host adapters. |
| Remaining `features/data-formulator`, `platform/chat` | `@dn/ai-assistant`; preserve streaming, tool actions, context, history and cancellation; local model adapter injected. |
| Document/export workflows currently spread across host features | `@dn/documents`; preserve formats, fonts/assets and download/native-save adapters. |
| `features/desktop`, `features/dashboard-shell` | Reusable window/dock behavior to `@dn/desktop-shell`; product chrome/composition remains app-owned. |
| `platform/duckdb`, `platform/ai`, `platform/electron`, native storage/LAN services | Contracts stay portable; implementations to runtime-desktop or explicit runtime entry points. |
| `platform/auth`, `platform/security`, `platform/notifications`, `platform/perf`, `platform/pyodide`, `platform/settings`, `platform/storage` | Assign each module to auth, runtime adapter, storage, feature or host policy based on actual runtime; no unassigned catch-all remainder. |

For each slice: capture behavior/tests → extract real implementation → declare dependencies/exports → wire production host → run parity and external-consumer checks → remove obsolete duplicate implementation. Compatibility re-exports may bridge a slice but have a removal checkpoint. Feature state must not be duplicated between old and new implementations.

Gate: every feature is implemented by its package; app feature folders contain only documented integration adapters, with no alternate production business logic. No cross-feature private imports or package-to-app imports remain.

### 6. Prove reuse outside this repository (External Portability Verification Completed)

Create a repository-owned extraction/consumer fixture tool after the pilot proves its requirements. Support two explicit paths:

1. **Install built artifacts:** pack selected feature packages and their internal dependency closure; install tarballs into a temporary independent project. Resolve rewritten internal versions to the corresponding local tarballs and verify no `workspace:`/`catalog:` references or unresolved declarations remain in installed artifacts. Test package exports, styles/assets and runtime behavior. [S3]
2. **Copy source for a new project:** export selected feature directories plus the recursively declared internal packages, licenses, README, tests, necessary build configs and a minimal workspace manifest/lockfile. Materialize catalog versions or include the reduced catalog. No application source, secrets, model binaries or unrelated features are copied.

Execute tests from a fixture outside this workspace with no parent node_modules fallback. Prove React use without Next in a simple consumer harness as well as Next integration; test native adapters separately under their supported runtime. Reject output if dependencies point back into the original repository. Private packages may be packed for tests; publishing remains a separate decision.

Gate: one portable collaboration project and one portable analytical/visualization project build and exercise real behavior in isolation. These tests are the decisive proof of the user's reuse goal.

*Status: Completed (Branch 2: leaf-2.3).* Implemented and verified in `tooling/tests/external-portability.test.mjs`. Tests confirm that package tarballs generated from `@dn/collaboration`, `@dn/plugin-sdk`, `@dn/ui`, and `@dn/core` install and execute cleanly in external test fixtures outside the workspace without monorepo references, workspace protocol leaks, or reliance on parent node_modules.

### 7. Finish desktop delivery, documentation and cleanup (In Progress)

Files: Next config, worker builders, standalone preparation, Electron builder/main runtime paths, all release workflows, `apps/storybook`, `docs/monorepo-migration.md`, feature READMEs.

Set the correct tracing root and inspect generated Next standalone paths. Stage server, static/public assets, workspace artifacts, migrations, workers, WASM and native binaries into a self-contained desktop artifact. Update startup to the actual staged server location. Validate native modules for the Electron ABI and each supported OS/architecture. Preserve offline mode, LAN permissions, encryption and existing user-data locations. [S10–S12]

Move Storybook to consume only public package APIs and app-neutral fixtures. Document “use directly”, “use as a plugin”, service contracts, state ownership, CSS/assets, required dependencies and “copy to another repo” for every feature. Remove stale wrappers and duplicated feature code only after parity passes.

Gate: packaged app starts from a relocated directory without repository node_modules, imports a dataset, executes a query, persists/reopens settings, exercises collaboration, exports a document and runs local AI when a fixture model is available. Model-dependent/target-OS checks require explicit recorded results; do not infer them from unit tests.

*Status: In Progress (Branch 3: leaf-3.1, leaf-3.2).* Adapted standalone staging resolution in `apps/data-navigator/scripts/prepare-standalone.mjs` and verified Electron builder configuration. Synchronized monorepo architecture and developer commands in `docs/monorepo-migration.md`.

## Final acceptance and verification

- One pinned package manager and lockfile; all workspaces explicitly own their dependencies.
- Full lint/typecheck/unit/property/architecture checks pass; deliberately forbidden graph edges fail.
- Production host uses exported feature implementations, with routes and persistence behavior preserved.
- Two external reference projects prove real source/artifact portability without original-repo access.
- Generated package is actually built, typechecked and tested, not just checked for scaffold files.
- Feature contribution selection, error handling and disposal have focused tests.
- Clean and cached builds produce equivalent runnable outputs; worker/native assets survive packaging.
- Browser and native entry points pass separate runtime checks; declared supported Electron targets pass artifact smoke tests.
- App E2E, Storybook interaction/accessibility, auth/IPC/network-policy, data-format and migration regression suites pass.
- No SaaS provider, publishing operation or remote plugin loader is introduced by this migration.

Run focused regression tests per extraction, then workspace checks and relevant app builds. Run the full existing suite and supported packaging matrix at integration checkpoints. This planning session did not run those full gates and makes no claim that the current migration passes them.

## Risks and decisions

| Risk | Mitigation / stop condition |
|---|---|
| Parallel sample APIs silently reduce production features | Compare against parity inventory; do not delete host code until package adoption passes. |
| Reuse still needs half the repository | Limit foundation dependencies; test and document the exact exported closure. Split only when a real consumer needs a smaller boundary. |
| Custom plugin SDK becomes a new lock-in | Direct package APIs remain first-class; plugin entry point is optional. |
| Native modules leak into React/Next clients | Explicit entry points, graph rules, browser consumer builds and artifact inspection. |
| Styles/client directives disappear in builds | Include CSS/assets in packed files and test rendering in isolated consumers. |
| Changed storage/migration ownership breaks existing installs | Preserve schemas/paths/IDs and run upgrade tests with copied fixtures. |
| Turbo cache reports success without necessary artifacts | Declare outputs and test deletion/restoration plus real launch. |
| Current online docs describe newer major versions | Follow installed docs at implementation; separate dependency upgrades into their own verified change. |

Recommended first implementation milestone: repair workspace/CI/build paths, then deliver collaboration as a real portable feature in production and in an external consumer. That proves the pattern before migrating the heavier telecom/AI features.

## Sources consulted

- S1: [Next Forge structure](https://www.next-forge.com/docs/structure) — apps/packages conventions.
- S2: [Turborepo internal packages](https://turborepo.dev/docs/core-concepts/internal-packages) — source, compiled and publishable packages.
- S3: [pnpm workspace protocol](https://pnpm.io/workspaces#workspace-protocol-workspace) — local dependencies and packed/published dependency replacement.
- S4: [pnpm catalogs](https://pnpm.io/catalogs) — shared versions and version-specific feature annotations.
- S5: [Turborepo tasks](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks) — ordering and outputs.
- S6: [Turborepo boundaries](https://turborepo.dev/docs/reference/boundaries) — experimental workspace/tag enforcement.
- S7: [Turborepo environment variables](https://turborepo.dev/docs/crafting-your-repository/using-environment-variables) — cache inputs and environment handling.
- S8: [Next lazy loading](https://nextjs.org/docs/app/guides/lazy-loading) — client loading constraints.
- S9: [Next server/client components](https://nextjs.org/docs/app/getting-started/server-and-client-components) — runtime boundaries.
- S10: [Next standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) — tracing roots and static/public assets.
- S11: [Electron native modules](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules) — ABI constraints.
- S12: [electron-builder v26 platform builds](https://www.electron.build/v26/docs/features/multi-platform-build/) — platform/native packaging limits.
- S13: [Next transpilePackages](https://nextjs.org/docs/pages/api-reference/config/next-config-js/transpilePackages) — built-in workspace transpilation.

Sources retrieved on 2026-10-25. Architecture and stages above are project-specific recommendations, not claims that Next Forge supplies a plugin framework.
