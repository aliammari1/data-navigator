# Monorepo migration review and gap-closure plan

> Historical review: the proposed collaboration demo was removed. The only product app is `apps/data-navigator`; collaboration remains a package used by that app. See [package ownership](architecture/package-ownership.md) for the current inventory.

Date: 2026-10-25. Reviewed HEAD: `f06f7e0` (working tree clean at review start).
Status: review complete; follow-up implementation proposed, not executed.

## Outcome

The migration is not complete. Workspace infrastructure, reusable package fragments and plugin contracts exist, but production adoption, independent portability and delivery automation still have material gaps. Preserve the existing work; finish these boundaries rather than restart the repository.

The user's acceptance target remains: take feature code into a future repository and build a different product. A folder, descriptor or passing workspace test alone does not establish that outcome.

This review inspected current code, compared it with `docs/portable-features-migration-plan.md`, ran focused existing checks, and researched official tool documentation. It changes planning documents only. No packages were installed and no application source was edited.

## Verified progress and test evidence

| Evidence | Result and limit |
|---|---|
| `node --test tooling/tests/workspace-generator.test.mjs apps/collaboration/tests/standalone-proof.test.mjs tooling/tests/external-portability.test.mjs` | 14 tests passed. The portability test uses workspace symlinks; this is not an independent installation proof. |
| `pnpm run check:workspaces` | Turbo checked 1,395 files in 20 packages without issues; four generator tests passed. Does not prove unconfigured source/runtime boundaries. |
| `pnpm --filter @dn/plugin-sdk --filter @dn/collaboration run test` | 14 SDK tests and nine collaboration tests passed across five files. Does not exercise production integration. |
| App-local build TS config | `apps/data-navigator/tsconfig.build.json:1` exists now. |
| Next standalone tracing | `apps/data-navigator/next.config.ts:18` configures the repository tracing root. |
| Nested standalone paths | Resolver at `apps/data-navigator/scripts/prepare-standalone.mjs:13` and startup handling at `apps/data-navigator/electron/main.ts:2098` account for the monorepo layout. |
| Workspace typecheck hook | `lefthook.yml:19` now invokes the workspace command. |

Full lint/typecheck, full application tests, Next/Electron builds, clean-cache restoration, OS installers and relocated runtime smoke tests were not run in this review. Packaging correctness remains unverified rather than a confirmed runtime failure. Initial test startup was blocked by mise's cache permissions; the focused checks ran successfully after escalation.

## Ranked findings

P1 = prevents the stated completion claim or breaks a delivery/integration path. P2 = hardening or remaining scope that must be completed before migration acceptance. Confidence is high for the cited source/config observations; runtime consequences not exercised below are labeled as risks.

### G1 — P1: External portability proof still depends on this repository

**Evidence:** `tooling/tests/external-portability.test.mjs:252` links collaboration/core/UI back into the original workspace; `:269` links React from the demo workspace. Core execution imports the repository's dist files directly. Source-copy verification at `:401` scans copied files but does not install, typecheck or build the copied project. The test does not run `pnpm pack` or install tarballs despite the completion claim in `docs/portable-features-migration-plan.md` Stage 6.

**Impact:** Node can resolve dependencies from real paths inside the original repository. Missing dependencies, missing packed files, declaration errors, CSS omissions and source-build config dependencies can pass unnoticed. `packages/collaboration/tsconfig.json:2` extends `../../tooling/typescript/react.json`, which the current source-copy simulation does not supply as a tested independent build.

### G2 — P1: Collaboration plugin declares a runtime dependency as development-only

**Evidence:** `packages/collaboration/src/plugin/index.ts:67` re-exports SDK runtime values; emitted `packages/collaboration/dist/plugin/index.js:2` imports `@dn/plugin-sdk`. `packages/collaboration/package.json:39` declares that SDK only in devDependencies.

**Impact:** Installing the plugin entry point without monorepo development dependencies can leave an unresolved runtime import. The current external test imports the main collaboration entry, not `@dn/collaboration/plugin`, and does not expose this condition.

**Decision to implement:** remove unnecessary SDK runtime re-exports if the plugin only needs descriptor types; otherwise declare the SDK as a runtime dependency (or a documented peer if host ownership is intentional). Preserve resolution of public declaration references as well as JavaScript imports.

### G3 — P1: Production collaboration remains host-local

**Evidence:** package adoption in `apps/data-navigator/src/features/collaboration/lib/room.ts:23` is primarily type reuse. The real screen still imports Yjs/LAN/telecom and host services in `apps/data-navigator/src/features/collaboration/screens/CollaborationScreen.tsx:39`. The desktop registry at `apps/data-navigator/src/features/desktop/core/app-registry.tsx:134` loads the host-local screen.

**Impact:** copying the extracted package does not provide the production collaboration feature. Stage 3 is not complete against the original parity requirement. Preserve the production behavior while extracting it; do not substitute the smaller in-memory/sample UI.

### G4 — P1: Plugin composition is not connected to the production shell

**Evidence:** the composition implementation at `apps/data-navigator/src/composition/feature-composition.ts:114` is referenced by its test surface rather than production composition. Global collaboration imports/mounts remain at `apps/data-navigator/src/features/dashboard-shell/components/dashboard-client-shell.tsx:8` and `:74`. The direct route remains at `apps/data-navigator/src/app/dashboard/collaborative/page.tsx:6` and `:55`.

The descriptor points to `/workspace/collab` in `packages/collaboration/src/plugin/index.ts:19` and `:48`, while the application route is `/dashboard/collaborative`. Its commands at `:28` declare no handlers, and the composition executor throws for handlerless commands at `apps/data-navigator/src/composition/feature-composition.ts:309`.

**Impact:** selecting/omitting a plugin does not currently control real application screens, overlays, direct routes or startup effects. These are inactive integration gaps, not evidence that existing hardcoded navigation currently breaks.

### G5 — P1: CI and release automation still contains unmigrated commands and paths

**Evidence:** root `package.json:14` lacks `test:eval`, `test:mutation`, `test:release-provenance`, `audit:security`, `audit:security:full`, `release:version` and `release:publish`, while callers remain in `.github/workflows/quality.yml:83`, `:96`, `:99`, `.github/workflows/ci.yml:206`, `:303`, `:306`, and `.github/workflows/release.yml:89`.

`.github/workflows/ci.yml:150` and `.github/workflows/release.yml:259` still execute moved scripts from root. Electron workflow path filters at `.github/workflows/electron-linux.yml:16` and `electron-windows.yml:28` omit app/package source paths. Builder invocations at Linux `:131` and Windows `:236` still point at the root config. Linux artifact handling at `:140` and `:156` still expects root `dist`.

**Impact:** relevant changes can miss packaging triggers; invoked commands/config paths can fail; artifacts can be looked up in the wrong location. Root forwarding scripts fixed part, but not all, of the migration.

### G6 — P1: Source boundary checks do not cover the intended package graph

**Evidence:** `apps/data-navigator/package.json:41` runs dependency-cruiser only on host-local `src electron scripts .storybook`. Root rules at `.dependency-cruiser.js:20` target `^packages/`; native restrictions at `:26` and `:34` enumerate only core/data/UI. The separate architecture script at `apps/data-navigator/scripts/check-architecture.mjs:111` checks selected package paths/aliases, not the full native and cross-feature import policy. Several newer packages do not have runtime tags.

**Impact:** successful boundary checks are weaker than the stated portable/browser/native guarantees. Root `check` also omits the architecture/dependency/dead-code commands and external portability test.

### G7 — P2: Build cache and development readiness are incompletely modeled

**Evidence:** `turbo.json:9` declares only build/typecheck/test/dev; outputs include dist and Next but not Electron `build/**` or worker output generated at `apps/data-navigator/esbuild.workers.mjs:13`. Direct desktop build at `apps/data-navigator/package.json:28` lacks an explicit upstream package-build step. Dev has no prerequisite build at `turbo.json:13`.

**Risk:** clean dev can race package generation; direct desktop builds can use stale package output; cache restoration can omit generated artifacts. These need controlled clean-worktree tests, not assumptions based on a warm checkout.

Setup caching still targets root `.next/cache` at `.github/actions/setup/action.yml:50`; coverage/Playwright uploads use root paths at `.github/workflows/ci.yml:115` and `:274`.

### G8 — P2: Composition edge cases and remaining feature scope are unfinished

**Evidence:** `feature-composition.ts:254` and `:265` overwrite duplicate command/screen IDs in Maps while retaining array entries. `:315` activates sequentially without rollback of earlier activations when a later plugin fails. Teardown at `:324` is forward-order and stops if one disposer throws.

`apps/collaboration/package.json:8` has only typecheck-style build and tests, with no runnable app. React remains a devDependency. There is no second analytics/visualization external consumer. The original plan itself still lists Stage 5 extraction as queued and Stage 7 as in progress. Storybook remains in the product app.

**Impact:** contracts and sample packages are not complete reusable features. Documentation overstates some milestones and misdescribes commands at `docs/monorepo-migration.md:122` (dev:app), `:123` (build:app), and `:126` (desktop:build).

## Implementation plan

### 1. Repair completion evidence and the delivery gate (G5, G6)

Preserve the original plan as history but correct stage status and command descriptions. Inventory all workflow/action/hook commands with their working directories, dependency owners, input paths, outputs and triggers. Restore intended script ownership or consistently change callers. Audit the existing Changesets workflows too; retaining an existing release flow differs from introducing package publication.

Make package graph checks run from a stable repository root and scan every relevant source workspace. Classify portable/browser/server/native packages and entry points, forbid package-to-app and cross-feature private imports, and retain intentional public dependency edges. Add temporary negative fixtures for each rule; a check must reject the fixture and pass when it is removed. Wire external portability and graph checks into root verification and CI.

**Acceptance:** no workflow invokes an absent script/config; app/package-only changes trigger relevant packaging jobs; artifacts resolve under the actual app output directory; negative import fixtures fail; required checks cannot silently scan zero package files. Validate release commands in non-publishing mode—do not push, tag, sign or publish for this task.

### 2. Make packed entry points correct and test them independently (G1, G2)

Fix SDK dependency ownership and audit every exported subpath against emitted runtime and declaration imports. Fresh-build the selected package dependency closure, pack each package with pnpm, and install the tarballs into a temporary consumer outside the workspace. Bind local internal versions to their corresponding tarballs without rewriting away defects in the packages under test.

Disallow symlinks/realpaths into the source checkout and clear injected module-resolution paths. Inspect packed manifests for unresolved workspace/catalog specifiers. Import all supported public entries, including `@dn/collaboration/plugin`, and compile a TS consumer under the module modes actually promised by each package. Do not assume all packages need CJS; test it when advertised.

Add a rendered React consumer with interaction and CSS/asset checks, plus a Next consumer for client/server boundary behavior. Pure domain imports must work without pulling UI/native runtime requirements unless explicitly documented. Add publint and Are The Types Wrong as development checks after pinning versions; they complement behavior tests.

**Acceptance:** fresh tarballs install, typecheck and exercise direct and plugin APIs without the original workspace; intentionally removing a runtime dependency or packed asset fails the appropriate check; stale pre-existing dist cannot satisfy the gate.

### 3. Provide an actual source-copy path and runnable reference app (G1, G8)

Export the selected source packages plus their declared internal dependency closure, configs, tests, styles/assets, README and licenses. Include the needed TypeScript tooling/config files or make the copied configs standalone. Supply a minimal workspace, pinned external versions/catalog and reproducible install instructions; exclude secrets, application state and unrelated product source.

Run install/build/typecheck/tests from the detached copy. Turn `apps/collaboration` into a runnable reference app with runtime React dependencies and explicit styles. Demonstrate direct component/service usage without the plugin SDK first. Add an analytics/visualization consumer as the second independent example.

**Acceptance:** two detached projects build and exercise real behavior; copied configs resolve locally; no consumer imports the source checkout, the production app or unrelated features.

### 4. Finish production collaboration extraction and composition (G3, G4, G8)

Capture current production workflows and regression tests for presence, comments, permissions, reconnect, persistence, invitation and shared context. Extract the actual implementation behind portable contracts and runtime adapters. Wire the host to those exported implementations; retain thin route/auth/IPC/product adapters.

Connect one production composition catalog to desktop launcher, navigation, command handlers, global providers/overlays and startup effects. Preserve existing route/command IDs or provide explicit compatibility mappings. Gate direct pages/API adapters for omitted features; hiding navigation is insufficient. Keep authorization checks independent of feature availability.

Validate duplicate contribution IDs before activation. Roll back already activated resources in reverse order on failure; make disposal idempotent and attempt all disposers even when one fails. Add version compatibility handling only to the extent the public SDK contract promises it.

**Acceptance:** production uses the extracted feature; included selection retains parity; omitted selection has no UI/commands/connections and cannot be opened through a direct route; contributed commands execute real actions; failure/retry/disposal tests leave no leaked subscriptions.

### 5. Complete task orchestration and verify real desktop artifacts (G5, G7)

Model library build, workers, Next, Electron and desktop assembly with explicit prerequisites and outputs. Keep publishing/signing/migrations non-cacheable. Ensure clean dev and direct desktop commands build upstream packages; persistent watchers do not prove readiness. Include output-affecting environment/config/feature choices in cache inputs.

Test from a disposable clean worktree. Build once, remove generated outputs there, restore from cache, then launch and compare required artifacts. Retain the new standalone path resolution; validate it with a relocated packaged app that has no repository node_modules. Check native ABI, workers/WASM/static assets, migrations, local database paths, LAN/auth behavior and offline model integration on supported OS/architectures.

**Acceptance:** clean and cached artifacts both launch; dependency edits rebuild necessary consumers; dataset import/query, settings restart, collaboration and export smoke tests pass; unavailable model/OS cases remain explicitly unverified, not marked complete.

### 6. Finish remaining feature adoption and developer organization (G8)

Reuse the original Stage 5 destination map, with an adoption table for every package: actual production implementation, production consumer, public API, runtime adapters, parity tests, external test and README. Extract settings/catalog/import before the heavier telecom and AI features where their dependency graph permits. Move shared widget contracts out of feature-private implementations. Remove duplicate host logic only after parity passes.

Move Storybook to its own app once it can consume public APIs and app-neutral fixtures. Document direct use, plugin use, styling, persistence ownership and source-copy dependencies for every reusable feature. Do not create placeholder packages to make the tree look complete.

**Acceptance:** every feature claimed portable is production-adopted and independently consumable; host feature directories contain only documented integration code; no unsupported completion claims remain.

## Tools researched for closing these gaps

Use the existing toolchain first. Only two new developer tools are recommended initially; no plugin framework or new production dependency is necessary.

| Tool | Use here | Limit / decision |
|---|---|---|
| [pnpm pack](https://pnpm.io/cli/pack) | Build the exact artifacts future consumers receive, with their dependency closure. | Existing tool. Packing alone does not test installation, types, UI or assets. |
| [publint](https://publint.dev/docs/cli) | Check packed manifests, exports and package compatibility. Supports a tarball path and strict warnings. | Recommended development addition. Does not replace external runtime tests. |
| [Are The Types Wrong](https://github.com/arethetypeswrong/arethetypeswrong.github.io/blob/main/packages/cli/README.md) | Check ESM/CJS declarations and TypeScript resolution of packed exports. | Recommended development addition. Feed the pnpm tarball; `attw --pack` uses npm. Select a profile matching supported consumers. |
| [dependency-cruiser](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md) | Enforce source-level layering, forbidden native imports and declared dependencies. | Already installed. Fix scan roots/coverage and test rules with violations. |
| [Knip workspaces](https://knip.dev/features/monorepos-and-workspaces) | Find unconsumed exports, dependencies and configuration entry points across workspaces. | Already installed. Model actual plugin/route entry points to avoid suppressing real unused code. |
| [Turbo boundaries](https://turborepo.dev/docs/reference/boundaries) | Workspace edges and runtime tags. | Already installed, experimental. Passing results do not establish every source/runtime boundary. |
| [Turbo task configuration](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks) | Express prerequisites, outputs and cache behavior. | Existing tool; validate artifact restoration and process readiness. |
| [Syncpack](https://github.com/jamiemason/syncpack) | Detect catalog/version-policy drift if it becomes a recurring issue. | Optional; no demonstrated need to add it before closing runtime/integration gaps. |
| [Changesets](https://github.com/changesets/changesets/blob/main/site/guide/getting-started.md) | Version/publish packages when distribution is wanted. | Existing workflows must be repaired or intentionally scoped. Do not introduce publishing as a prerequisite for code reuse. |
| [pnpm deploy](https://pnpm.io/cli/deploy) | Potential later runnable-app dependency-closure staging. | Not a replacement for packed-feature tests or Electron artifact validation. Pinned pnpm 11 requires checking injected-workspace/legacy behavior; current docs cover newer pnpm too. |

Illustrative commands after adding pinned developer checks and implementing a package-closure build:

```sh
pnpm --filter @dn/collaboration pack --pack-destination /tmp/dn-portability-artifacts
pnpm exec publint /tmp/dn-portability-artifacts/dn-collaboration-0.0.0.tgz --strict
pnpm exec attw /tmp/dn-portability-artifacts/dn-collaboration-0.0.0.tgz --profile node16
```

Create the destination first, use the filename returned by pack, and repeat across the internal closure. These are proposed commands, not checks run in this review. Keep installation and runnable/typechecking consumer fixtures as separate gates. Verify/pin tool versions at adoption; do not combine framework major upgrades with the migration.

## Completion rule

Close a gap only with a linked test/log/artifact that proves its acceptance criterion. A package test cannot close a host-integration claim; workspace symlinks cannot close an independent-portability claim; staging unit tests cannot close an installed-desktop claim.

Recommended next milestone: restore reliable delivery checks, fix the plugin export dependency, and replace the simulated external test with real packed and source-copy consumers. Then complete production collaboration integration before repeating the pattern across the remaining features.
