# Plan: Monorepo Migration Gap Closure

Scope: monorepo-gap-closure
Depth: tree 3
Mode: orchestrated

## Contract

Decide before fan-out:

- Interfaces: Next Forge apps/packages structure; flat packages/* workspaces; @dn/plugin-sdk runtime dependency; real tarball packaging with publint and attw validation; detached external consumer execution; resilient composition seam with rollback and reverse-order teardown; production shell and app registry wiring.
- Ownership: Complete repository-relative paths per leaf; disjoint, non-overlapping globs.
- Dependencies: Wave 1 leaves have no dependencies; Wave 2 depends on Wave 1; Wave 3 depends on Wave 2.
- Host launch mode: native subagents via invoke_subagent.
- Wave policy: independent READY leaves launched in dispatch waves with max host concurrency 3.
- Toolchain: Node >=24, pnpm 11.28.2, Turbo 2.11.10, TypeScript 6.0.3, Vitest 4.1.12, publint 0.3.25, attw 0.18.5, bash/sh.
- Conventions: Dual ESM/CJS compilation via tsdown where applicable; strict typecheck with tsc --noEmit; zero circular imports; zero cross-feature private imports; Lore git commit protocol.
- Manual review: Consequential architectural seams and packaging configs reviewed by principal engineer.

## Current contract inventory

Contract revision: 1. Before fan-out, reread the original request and current amendments. Record every independently omittable required outcome and every constraint that changes acceptance.

| ID | Required outcome or constraint | Owner | Observing gate or manual review | Disposition | Revision |
|---|---|---|---|---|---|
| C1 | publint and @arethetypeswrong/cli installed and integrated with package scripts | leaf-1.1 | leaf-1.1:G1 | ACTIVE | 1 |
| C2 | @dn/collaboration package declares @dn/plugin-sdk in runtime dependencies | leaf-1.1 | leaf-1.1:G2 | ACTIVE | 1 |
| C3 | CI workflows and Turborepo cache outputs updated for monorepo paths and build artifacts | leaf-1.2 | leaf-1.2:G1 | ACTIVE | 1 |
| C4 | Full package graph boundary checks enforced via dependency-cruiser and architecture guard | leaf-1.3 | leaf-1.3:G1 | ACTIVE | 1 |
| C5 | Real tarball packaging via pnpm pack verified with publint and attw | leaf-2.1 | leaf-2.1:G1 | ACTIVE | 1 |
| C6 | Completely detached external consumer installation & execution test proving zero monorepo leaks | leaf-2.2 | leaf-2.2:G1 | ACTIVE | 1 |
| C7 | Standalone source-copy build fixture proving independent project compilation | leaf-2.3 | leaf-2.3:G1 | ACTIVE | 1 |
| C8 | FeatureCompositionSeam hardened with deduplication, rollback on failure, and safe reverse teardown | leaf-3.1 | leaf-3.1:G1 | ACTIVE | 1 |
| C9 | Collaboration plugin descriptor aligned with host route and actionable command handlers | leaf-3.2 | leaf-3.2:G1 | ACTIVE | 1 |
| C10 | Production dashboard shell and app registry wired to composition seam and plugin contributions | leaf-3.3 | leaf-3.3:G1 | ACTIVE | 1 |

## State vocabulary

Leaf state is exactly one of: WAITING, READY, IN-FLIGHT, VERIFIED, ABANDONED.
Branch state is exactly one of: OPEN, VERIFIED, ABANDONED.

## Tree

- 1 Monorepo Migration Gap Closure ...................... GATES.md
  - 1.1 Foundation & Tooling Gap Closure ................ gates/node-1.md
    - 1.1.1 Dependencies, Packaging & Tooling ........... gates/leaf-1.1.md
    - 1.1.2 CI Workflows & Turbo Cache Modeling ......... gates/leaf-1.2.md
    - 1.1.3 Full Repository Boundary & Architecture Guard gates/leaf-1.3.md
  - 1.2 Portable Tarball Packaging & Detached Proofs .... gates/node-2.md
    - 1.2.1 Pnpm Tarball Packing & Lint/Type Validation . gates/leaf-2.1.md
    - 1.2.2 Detached External Consumer Execution ........ gates/leaf-2.2.md
    - 1.2.3 Detached Source-Copy Build & Typecheck ...... gates/leaf-2.3.md
  - 1.3 Production Feature Adoption & Shell Composition . gates/node-3.md
    - 1.3.1 Resilient Composition Seam .................. gates/leaf-3.1.md
    - 1.3.2 Collaboration Plugin Descriptor & Commands .. gates/leaf-3.2.md
    - 1.3.3 Shell & App-Registry Production Wiring ...... gates/leaf-3.3.md

## Leaf dispatch table

| Leaf | Owns | Needs | Tier | Planned wave | State |
|---|---|---|---|---|---|
| 1.1 | packages/collaboration/package.json, package.json | - | mechanical | 1 | VERIFIED |
| 1.2 | .github/workflows/**, turbo.json | - | mechanical | 1 | VERIFIED |
| 1.3 | .dependency-cruiser.js, apps/data-navigator/scripts/check-architecture.mjs | - | judgment | 1 | VERIFIED |
| 2.1 | tooling/tests/pack-validation.test.mjs, packages/*/package.json | 1.1, 1.2, 1.3 | judgment | 2 | VERIFIED |
| 3.1 | apps/data-navigator/src/composition/feature-composition.ts, apps/data-navigator/tests/composition/** | 1.1, 1.2, 1.3 | judgment | 2 | VERIFIED |
| 3.2 | packages/collaboration/src/plugin/**, packages/collaboration/tests/plugin-descriptor.test.ts | 1.1, 1.2, 1.3 | judgment | 2 | VERIFIED |
| 2.2 | tooling/tests/external-portability.test.mjs, apps/collaboration/** | 2.1, 3.1, 3.2 | judgment | 3 | VERIFIED |
| 2.3 | tooling/tests/source-copy-build.test.mjs | 2.1, 3.1, 3.2 | mechanical | 3 | VERIFIED |
| 3.3 | apps/data-navigator/src/features/dashboard-shell/**, apps/data-navigator/src/features/desktop/core/app-registry.tsx, apps/data-navigator/src/app/dashboard/collaborative/page.tsx | 2.1, 3.1, 3.2 | judgment | 3 | VERIFIED |

## Status log

Append events to `.unlazy/monorepo-gap-closure/status.log`.
