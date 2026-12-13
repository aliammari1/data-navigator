# Ownership Map

All source paths below are relative to `apps/data-navigator/src/`. These are responsibility assignments, not blind folder moves. Before each slice, record exact modules, imports, test owners, persistence readers/writers, and exported names in its implementation review.

| Current responsibility | Authoritative destination | Remains in app/runtime |
| --- | --- | --- |
| `features/csv-parser`, `features/data-import`, pure `platform/parsers` | `@dn/data-import` | Native file/ingest invocation and worker entrypoints |
| `features/folders` | `@dn/data-catalog` | Host route registration and persistence adapter wiring |
| `features/settings`, portable settings behavior | `@dn/settings` | Native settings invocation and environment configuration |
| `features/collaboration`, portable `platform/collab` | `@dn/collaboration` | Host transport, session/auth enforcement and LAN integration |
| `features/data-formulator` chart state/UI; `platform/viz` | `@dn/visualization` | Worker construction/assets, host file saving, query adapter |
| Formulator conversation/artifact coordination; `platform/chat` portable logic | `@dn/ai-assistant` | Native chat/operations command invokers |
| `platform/ai` portable helpers and contracts | `@dn/ai-engine` | Provider/native inference transport; Rust tool loop |
| `features/telecom` reports, sessions, domain formulas | New `@dn/telecom` | Product configuration, native queries and generated-file build wiring |
| Shared analytical metric/scope/result definitions | `@dn/analytics` | Native command serialization validated at adapter boundaries |
| `features/desktop`, `features/dashboard-shell` reusable behavior/UI | `@dn/desktop` | App registry wiring, routes/layouts and product composition |
| `platform/duckdb` portable query helpers/contracts | `@dn/data-engine` | Native DuckDB bridge and execution |
| `platform/storage` reusable contracts and helpers | `@dn/storage` | SQLite/OPFS/browser implementations at explicit environment entrypoints; app bootstrap |
| Document behavior and reusable screens | `@dn/documents` | Host open/save/print integration |
| Shared design primitives | `@dn/ui` | Product-specific composition and styling entrypoints |
| `platform/auth`, LAN, notifications, performance hooks, Pyodide, desktop bridge | App adapters by default | Move a pure piece only when its existing capability owner is clear; retain security checks at trust boundaries |
| `packages/electron-bridge` | Preserve current public surface until consumer audit | Remove/rename only after real consumers and runtime support are resolved; no automatic Electron revival |

Dependency direction: app composition/adapters → capability public interfaces → lower-level domain/utility interfaces. Analytics must not depend on ai-assistant; telecom may consume analytics. Assistant receives report context through its existing contracts rather than importing product-specific telecom implementation. Visualization receives query/save/worker dependencies without reaching into desktop state or app paths.

The existing `src/composition/plugins.config.ts`, `feature-composition.ts`, and `@dn/plugin-sdk` remain the composition mechanism. Bind services there and pass dependencies at construction or component/provider boundaries; feature internals must not acquire dependencies through a service locator.
