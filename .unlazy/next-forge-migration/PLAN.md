# Plan: Next Forge Monorepo with Portable Feature Plugins

Scope: next-forge-migration
Depth: tree 3
Mode: orchestrated

## Contract

Decide before fan-out:

- Interfaces: Next Forge apps/packages structure; flat `packages/*` with `@dn/*` namespace; `@dn/plugin-sdk` contract defining typed `FeaturePluginDescriptor`, contribution catalog (screens, commands, settings, navigation), and zero runtime dependencies; optional `./plugin` export on capability packages; host composition seam under `apps/data-navigator/src/composition`.
- Ownership: Complete repository-relative paths per leaf; disjoint, non-overlapping globs.
- Dependencies: Wave 1 leaves have no dependencies; Wave 2 depends on Wave 1; Wave 3 depends on Wave 2.
- Host launch mode: native subagents via invoke_subagent.
- Wave policy: independent READY leaves launched in dispatch waves with max host concurrency 4.
- Toolchain: Node >=24, pnpm 11.28.2, Turbo 2.11.10, TypeScript 6.0.3, Vitest 4.1.12, bash/sh.
- Conventions: Dual ESM/CJS compilation via tsdown where applicable; strict typecheck with tsc --noEmit; zero circular imports; zero cross-feature private imports.
- Manual review: Consequential architectural seams and packaging configs reviewed by principal engineer.

## Current contract inventory

Contract revision: 1. Before fan-out, reread the original request and current amendments. Record every independently omittable required outcome and every constraint that changes acceptance.

| ID | Required outcome or constraint | Owner | Observing gate or manual review | Disposition | Revision |
|---|---|---|---|---|---|
| C1 | Workspace orchestration scripts and hooks restored | leaf-1.1 | leaf-1.1:G2 | ACTIVE | 1 |
| C2 | Turbo generator typeless module warning eliminated | leaf-1.1 | leaf-1.1:G1 | ACTIVE | 1 |
| C3 | Dependency Cruiser and architecture guard rebased to monorepo layout | leaf-1.2 | leaf-1.2:G1 | ACTIVE | 1 |
| C4 | Local Next.js build tsconfig and Turbo outputs modeled | leaf-1.3 | leaf-1.3:G1 | ACTIVE | 1 |
| C5 | @dn/plugin-sdk package created with zero framework lock-in | leaf-2.1 | leaf-2.1:G1 | ACTIVE | 1 |
| C6 | Collaboration plugin descriptor and host composition seam wired | leaf-2.2 | leaf-2.2:G1 | ACTIVE | 1 |
| C7 | External consumer portability fixture proves zero monorepo leakage | leaf-2.3 | leaf-2.3:G2 | ACTIVE | 1 |
| C8 | Standalone asset preparation and Electron builder verified for monorepo | leaf-3.1 | leaf-3.1:G1 | ACTIVE | 1 |
| C9 | Monorepo architecture and capability documentation synced | leaf-3.2 | leaf-3.2:G1 | ACTIVE | 1 |

## State vocabulary

Leaf state is exactly one of: WAITING, READY, IN-FLIGHT, VERIFIED, ABANDONED.
Branch state is exactly one of: OPEN, VERIFIED, ABANDONED.

## Tree

- 1 Next Forge Monorepo Migration .......... GATES.md
  - 1.1 Workspace & Tooling Orchestration .. gates/node-1.md
    - 1.1.1 Orchestration Scripts & Generator Module Type .. gates/leaf-1.1.md
    - 1.1.2 Architecture Rules & Dependency Cruiser Rebase .. gates/leaf-1.2.md
    - 1.1.3 Next.js Build Config & Standalone Tracing ....... gates/leaf-1.3.md
  - 1.2 Plugin Architecture & Portable Features ............ gates/node-2.md
    - 1.2.1 @dn/plugin-sdk Package & Contract .............. gates/leaf-2.1.md
    - 1.2.2 Collaboration Plugin Descriptor & Host Seam .... gates/leaf-2.2.md
    - 1.2.3 External Consumer Portability Proof ............ gates/leaf-2.3.md
  - 1.3 Desktop Packaging & Documentation .................. gates/node-3.md
    - 1.3.1 Standalone Preparation & Packaging ............. gates/leaf-3.1.md
    - 1.3.2 Documentation Sync & Parity Verification ....... gates/leaf-3.2.md

## Leaf dispatch table

| Leaf | Owns | Needs | Tier | Planned wave | State |
|---|---|---|---|---|---|
| 1.1 | turbo/generators/**, package.json, lefthook.yml, .github/workflows/** | - | mechanical | 1 | VERIFIED |
| 1.2 | .dependency-cruiser.js, apps/data-navigator/scripts/check-architecture.mjs | - | judgment | 1 | VERIFIED |
| 1.3 | apps/data-navigator/tsconfig.build.json, apps/data-navigator/next.config.ts, turbo.json | - | mechanical | 1 | VERIFIED |
| 2.1 | packages/plugin-sdk/** | 1.1, 1.2, 1.3 | judgment | 2 | VERIFIED |
| 2.2 | packages/collaboration/src/plugin/**, packages/collaboration/package.json, packages/collaboration/tsdown.config.ts, apps/data-navigator/src/composition/**, apps/data-navigator/tests/composition/** | 1.1, 1.2, 1.3 | judgment | 2 | VERIFIED |
| 2.3 | tooling/tests/**, apps/collaboration/** | 1.1, 1.2, 1.3 | mechanical | 2 | VERIFIED |
| 3.1 | apps/data-navigator/scripts/prepare-standalone.mjs, apps/data-navigator/scripts/test-standalone-resolution.mjs, apps/data-navigator/electron-builder.config.ts | 2.1, 2.2, 2.3 | judgment | 3 | VERIFIED |
| 3.2 | docs/** | 2.1, 2.2, 2.3 | mechanical | 3 | VERIFIED |

## Status log

Append events to `.unlazy/next-forge-migration/status.log`.
