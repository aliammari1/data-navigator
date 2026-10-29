# Package ownership and migration status

This is a current-state inventory, not a declaration that every package is independently reusable. `apps/data-navigator` is the product host. It owns Next.js routes, Electron startup and packaging, authentication, native services, and the composition of reusable capabilities. `packages/*` are public workspace boundaries; their names should describe code they actually own. Each package owns its TypeScript configuration; `tooling/` holds repository checks and release automation. There is no collaboration demo application.

The status below uses **production import** only when application source or Electron source imports a package. That proves adoption of the imported API, not parity with the host's complete feature. **No production import found** means no import was found under `apps/data-navigator/src` or `apps/data-navigator/electron` during this inventory; confirm other consumers before changing or deleting a package.

| Package | Current owned code / public entry | Observed production use | Migration assessment |
| --- | --- | --- | --- |
| `@dn/plugin-sdk` | Descriptor types and registry; `.` | Host composition and desktop registry | Active foundation; plugin contributions still need end-to-end host behavior checks. |
| `@dn/core` | `ParsedData` contract and `formatBytes`; `.` | Type and formatter re-exports | Narrow primitive package; the name is broader than its current surface. |
| `@dn/ui` | Button and `cn`; `.`, `./utils` | Button and utility re-exports | Active design-system seed, not yet the entire product UI. |
| `@dn/data-engine` | Engine contracts, SQL guard, query builders and summary conversion; `.` | SQL guard, pushdown queries and summary conversion | Portable query and data contracts; the DuckDB runtime remains in the host. |
| `@dn/ai-engine` | AI contracts, structured-output parsing and schema conversion; `.` | Structured responses, repair and constrained-output schemas | Provider and model runtime implementations remain in the host. |
| `@dn/ai-assistant` | Assistant models, service and UI code; `.`, `./model` | Streaming thinking parser | The host retains its assistant streaming, tool and history implementation; other package services are not yet production-adopted. |
| `@dn/storage` | Storage contract and memory adapter; `.` | Storage type re-export | Production persistence remains host-owned; memory adapter is not a production persistence proof. |
| `@dn/electron-bridge` | IPC channel contracts and filter guard; `.` | Electron filter-guard re-export | Partial extraction; Electron process and IPC implementation remain in host. |
| `@dn/desktop` | Window types, canvas layout, snapping and icon placement; `.`, `./model` | Window and icon layout, snapping and `WindowRect` type | The app owns its single desktop UI and measures its canvas. |
| `@dn/collaboration` | Room models, UI and descriptor; `.`, `./model`, `./plugin` | Room activity and commands, room helpers, in-memory service and plugin descriptor | Room logic is shared; the host supplies LAN, DuckDB, authentication and telecom services. |
| `@dn/data-catalog` | Folder indexing, filtering, catalog UI and descriptor; `.`, `./model`, `./plugin` | Folder types, indexed tree and filtering | The host owns storage, folder screen and catalog bootstrap. |
| `@dn/data-import` | Delimiter detector, import types, wizard UI and descriptor; `.`, `./model`, `./plugin` | Import types, delimiter detection and descriptor | File reading and the import pipeline remain in the host. |
| `@dn/analytics` | Formatting, KPI components, contracts and descriptor; `.`, `./plugin` | Formatting re-export and descriptor | Partial adoption; telecom analysis remains host-owned. |
| `@dn/visualization` | Statistics, chart calculations and seeded RNG; `.` | Statistics, chart outlier detection and RNG re-exports | Shared chart utilities; visualization screens remain in the app. |
| `@dn/settings` | Schemas, backup, notification policy, UI and descriptor; `.`, `./plugin` | Settings schema, backup and notification policy | The host provides the settings store and side effects. |
| `@dn/documents` | Template descriptors, office helpers, UI and descriptor; `.`, `./plugin` | Office helpers/types and descriptor | Partial adoption; verify actual export workflows before claiming a portable documents feature. |

## Dependency direction

1. Application hosts may depend on package **public exports**. Packages must never import application source.
2. Runtime-neutral contracts and algorithms may be used by browser or native code. Browser-facing packages must not acquire an Electron or native dependency through a transitive import.
3. Feature packages may depend on explicit shared foundations such as `core`, `ui`, or `plugin-sdk`. Feature-to-feature integrations belong in the host until a public, stable contract justifies an edge.
4. The host provides persistence, LAN, authentication and native implementations behind feature contracts. A package is production-adopted only when the host uses its implementation for the real workflow, not merely its types, helpers or descriptor.

`pnpm-workspace.yaml`, package manifests and `turbo.json` currently describe only part of this policy. Source-level checks must scan package sources as well as the app; negative test fixtures should prove that forbidden edges fail.

## Completion evidence for each migrated feature

Record the production consumer, supported public entries, required adapters, parity tests, and a detached-consumer build. A fresh package build and packed or copied consumer must work without resolving files from this checkout. A package descriptor alone does not close the migration. For desktop behavior, also verify the installed artifact on a supported OS.

Avoid broad renames until package ownership is settled. In particular, reconcile `core`, `data-engine`, `analytics`, `visualization`, and the overlapping AI contracts against actual consumers before changing import paths. Remove a package or merge responsibilities only after its production imports and tests have moved.
