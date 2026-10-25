# Plan: Complete Portable Feature Plugin Migrations

Scope: feature-plugin-migration
Depth: tree 3
Mode: orchestrated

## Contract

Decide before fan-out:

- Interfaces: Next Forge apps/packages monorepo architecture; flat `packages/*` with `@dn/*` namespace; `@dn/plugin-sdk` foundational contracts for `FeaturePluginDescriptor`, `ScreenContribution`, `CommandContribution`, `SettingsContribution`, `NavigationContribution`; portable capability packages export headless domain from root and typed descriptor from `./plugin`; host composition seam in `apps/data-navigator/src/composition` directly consumes `@dn/plugin-sdk`.
- Ownership: Complete repository-relative paths per leaf; disjoint, non-overlapping globs.
- Dependencies: Wave 1 has no dependencies; Wave 2 depends on Wave 1; Wave 3 depends on Wave 2.
- Host launch mode: native subagents via invoke_subagent.
- Wave policy: independent READY leaves launched in dispatch waves with max host concurrency 3.
- Toolchain: Node >=24, pnpm 11.28.2, Turbo 2.11.10, TypeScript 6.0.3, Vitest 4.1.12, publint 0.3.25, attw 0.18.5, bash/sh.
- Conventions: Dual ESM/CJS compilation via tsdown; strict typecheck with tsc --noEmit; zero circular imports; zero cross-feature private imports; zero monorepo workspace leakage in packed artifacts.
- Manual review: Consequential architectural seams and packaging configs reviewed by principal engineer.

## Current contract inventory

Contract revision: 1. Before fan-out, reread the original request and current amendments. Record every independently omittable required outcome and every constraint that changes acceptance.

| ID | Required outcome or constraint | Owner | Observing gate or manual review | Disposition | Revision |
|---|---|---|---|---|---|
| C1 | @dn/settings exports ./plugin with typed descriptor, builds ESM/CJS, and tests pass | leaf-1.1 | leaf-1.1:G1 | ACTIVE | 1 |
| C2 | @dn/data-catalog exports ./plugin with typed descriptor, builds ESM/CJS, and tests pass | leaf-1.2 | leaf-1.2:G1 | ACTIVE | 1 |
| C3 | @dn/data-import, @dn/analytics, @dn/documents export ./plugin with descriptors and tests pass | leaf-1.3 | leaf-1.3:G1 | ACTIVE | 1 |
| C4 | Pnpm pack tarballs validate with publint and attw across all feature packages | leaf-2.1 | leaf-2.1:G1 | ACTIVE | 1 |
| C5 | Detached external consumer verifies multi-feature execution with zero workspace symlinks | leaf-2.2 | leaf-2.2:G1 | ACTIVE | 1 |
| C6 | Detached source-copy build fixture builds and typechecks all feature packages standalone | leaf-2.3 | leaf-2.3:G1 | ACTIVE | 1 |
| C7 | Host feature composition seam imports directly from @dn/plugin-sdk with multi-plugin catalog | leaf-3.1 | leaf-3.1:G1 | ACTIVE | 1 |
| C8 | Desktop app registry and dashboard shell wire all feature plugin descriptors cleanly | leaf-3.2 | leaf-3.2:G1 | ACTIVE | 1 |
| C9 | Boundary rules, architecture guard, and global quality checks pass across monorepo | leaf-3.3 | leaf-3.3:G1 | ACTIVE | 1 |

## State vocabulary

Leaf state is exactly one of: WAITING, READY, IN-FLIGHT, VERIFIED, ABANDONED.
Branch state is exactly one of: OPEN, VERIFIED, ABANDONED.

## Tree

- 1 Complete Portable Feature Plugin Migrations ............. GATES.md
  - 1.1 Capability Packages & Plugin Descriptors ............ gates/node-1.md
    - 1.1.1 Settings Feature Plugin Descriptor .............. gates/leaf-1.1.md
    - 1.1.2 Data Catalog Feature Plugin Descriptor .......... gates/leaf-1.2.md
    - 1.1.3 Data Import, Analytics & Documents Plugins ...... gates/leaf-1.3.md
  - 1.2 Tarball Packaging & Portability Verification ........ gates/node-2.md
    - 1.2.1 Multi-Package Tarball Packing & Lint ............ gates/leaf-2.1.md
    - 1.2.2 Multi-Feature Detached External Consumer ........ gates/leaf-2.2.md
    - 1.2.3 Multi-Package Detached Source-Copy Build ........ gates/leaf-2.3.md
  - 1.3 Host Composition Seam & App Registry Wiring ......... gates/node-3.md
    - 1.3.1 Feature Composition Seam Refactor to SDK ........ gates/leaf-3.1.md
    - 1.3.2 Desktop App Registry & Multi-Plugin Wiring ...... gates/leaf-3.2.md
    - 1.3.3 Architecture Boundaries & Monorepo Quality ...... gates/leaf-3.3.md

## Leaf dispatch table

| Leaf | Owns | Needs | Tier | Planned wave | State |
|---|---|---|---|---|---|
| 1.1 | packages/settings/** | - | judgment | 1 | READY |
| 1.2 | packages/data-catalog/** | - | judgment | 1 | READY |
| 1.3 | packages/data-import/**, packages/analytics/**, packages/documents/** | - | judgment | 1 | READY |
| 2.1 | tooling/tests/pack-validation.test.mjs | 1.1, 1.2, 1.3 | mechanical | 2 | WAITING |
| 2.2 | tooling/tests/external-portability.test.mjs | 1.1, 1.2, 1.3 | mechanical | 2 | WAITING |
| 2.3 | tooling/tests/source-copy-build.test.mjs | 1.1, 1.2, 1.3 | mechanical | 2 | WAITING |
| 3.1 | apps/data-navigator/src/composition/**, apps/data-navigator/tests/composition/** | 2.1, 2.2, 2.3 | judgment | 3 | WAITING |
| 3.2 | apps/data-navigator/src/features/desktop/core/app-registry.tsx, apps/data-navigator/src/features/dashboard-shell/** | 2.1, 2.2, 2.3 | judgment | 3 | WAITING |
| 3.3 | .dependency-cruiser.js, apps/data-navigator/scripts/check-architecture.mjs | 3.1, 3.2 | mechanical | 3 | WAITING |

## Status log

Append events to `.unlazy/feature-plugin-migration/status.log`.
