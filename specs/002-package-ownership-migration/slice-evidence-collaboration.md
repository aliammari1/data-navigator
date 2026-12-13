# Slice 5D Evidence: Collaboration Capability Ownership (`@dn/collaboration`) & Host Adapters

**Slice**: 5D — Collaboration (Tasks T054–T056)
**Branch**: `feat/tauri-migration` | **Baseline HEAD**: `bfb02840b37b71990aadf6730329b855bacee88b`
**Status**: Moved and verified: CRDT substrate, room model/hooks/stores, and (now) all collaboration components, hooks, room provider and screens behind a host port. Forwarding shims retained for consumers; contraction is lead-owned.

## 1. Pre-Existing Dirty Files Preserved

`features/collaboration/screens/CollaborationScreen.tsx` (M) and `tests/platform/collab/copy-text.test.ts` (M) were modified by concurrent workers and not touched.

## 2. Consumer Inventory (T054)

- Importers of `@/platform/collab`: `core/stores/collab-hub-store.ts`, `features/collaboration/{collab/collab-hub-crdt.ts,hooks/{useAnnotations,use-cursor-notes},lib/{room,room-provider,approval-export,use-presence}}`, `adapters/lan/lan-collab.ts`, `adapters/documents/documents-host.tsx`, dashboard-shell (collab bar, LAN control center, live cursors, topbar presence, nav button), desktop (inspector, StickyNotesApp, PdfViewer, app-registry), telecom (status panel, tab strip, report runtime, shared overview/ui hooks), moudir-canvas, message-bubble, settings notifications panel, `app/dashboard/collaborative/page.tsx`.
- Importers of `@/features/collaboration/*`: the same shell/desktop/telecom surfaces plus `tests/features/collaboration/**`.
- Host-only (stay in app): everything importing `@/platform/lan/lan-collab` (`use-lan`, `room-provider`, `use-follow-*`, `use-remote-cursors`, `use-cursor-notes`, `collab-hub-crdt.ts`), `@/platform/runtime-mode` (`use-current-page`, `use-remote-cursors`), `next/navigation`, `@/components/ui/*`. These and all `components/*`, `screens/*` and `room-actions.ts` (app `createId`) are unchanged.

## 3. Persisted Reader / Writer Trace (Frozen Invariants)

| Key / store | Owner | Notes |
| --- | --- | --- |
| `collab-hub-store` (zustand persist) | `core/stores/collab-hub-store.ts` (app) | Untouched |
| `collab:username` | host LAN/collab hub code | Untouched |
| IndexedDB `dn-room-<id>`, `collab-app-doc` | `attachPersistence` in `@dn/collaboration/crdt` | Docs names, one-persistence-per-name registry and `whenSynced` ordering unchanged (moved verbatim) |
| `dn-session` / `dn-invite` JWT, cookie `dn_guest_session` | App auth/LAN adapters (`platform/auth`, `adapters/lan`, Rust authority) | Not moved; no enforcement code touched |

## 4. Ownership Relocation

- `@dn/collaboration/crdt` (`"use client"`): moved verbatim from `platform/collab/*`: singleton `ydoc`, cross-tab sync, awareness/presence, `attachPersistence`/`clearStoredData`, `acquireRoomDoc`/`releaseRoom`, collab-hub annotation/approval/audit accessors, `copyTextToClipboard`, types. Superset of the old `index.ts`.
- `@dn/collaboration/client` (`"use client"`): `acquireRoom`/room record normalizers, `useYArray`/`useYMap` helpers (`use-y`), `useRoomRecords`, `usePresence`, collab audio, UI events, `useCursorChatStore`, `useTabCollabDialogStore`.
- Only dependency edge change: `collab-hub-doc.ts` generated ids with app `createId()`; the package uses `nanoid` `customAlphabet` with the identical base-36, 10-char alphabet (existing dependency version). New package manifest deps are existing versions: `yjs 13.6.31`, `y-protocols 1.0.7`, `y-indexeddb 9.0.12`, `nanoid 5.1.16`, peer/dev `zustand`. Installed with `pnpm install --offline --filter @dn/collaboration`.
- Shims (forwarding only): `platform/collab/{index,awareness,collab,collab-hub-doc,copy-text,persistence,room-doc,types}.ts`, `features/collaboration/lib/{room,use-y,use-room-records,use-presence,collab-audio,collab-ui-events}.ts`, `features/collaboration/stores/{cursor-chat-store,tab-collab-dialog-store}.ts`.
- LAN/WebSocket transport, auth enforcement and server authority were not moved. They stay in `adapters/lan` / `adapters/auth` and the Rust authority; no `adapters/collab/` was needed because no new host crossing was introduced (the package reads no host state; LAN adapters keep importing the CRDT API through the shim path).
- Tests relocated with the code (they mocked the old app paths): `lib/room.test.ts` and `lib/use-presence.test.ts` → `packages/collaboration/tests/`, mocking the package-internal `../src/crdt/index.js`.

### 4b. UI, Hooks and Screens (follow-up move)

- `@dn/collaboration/ui` (`"use client"`): all `features/collaboration/{components,hooks,screens}`, `lib/{approval-export,room-actions,room-provider,use-lan}` and the `collab-hub-crdt` React glue, with `@dn/ui/*` subpaths for primitives, `@dn/visualization/ui` for the chart, `@dn/storage` for the frozen `STORAGE_KEYS`, and `qrcode`/`motion`/`lucide-react`/`@tanstack/react-virtual`/`sonner` as declared dependencies. `next/image` became a plain `<img>` (data-URL QR, was `unoptimized`).
- `@dn/collaboration/host` (`"use client"`): `CollaborationHostPorts` and `configureCollaborationHost()`; delegating accessors (`getLANPeers`, `useDashboardAccess`, `useRouter`, `useCollabHubStore`, …) so components keep their call shape. Ports: LAN transport (`CollaborationLanPort`), access (`CollaborationAccess`), runtime mode, router/pathname, app commands, hub preferences (the persisted `collab-hub-store` stays in the app), workspace counts, telecom cache counts, read-only DuckDB query, CSV export, id factory.
- `@dn/collaboration/model/lan.ts`: LAN identity vocabulary (`LANRole`, `GUEST_PERMISSIONS`, `isGuestPermission`, `LANPeer`, `LANCursor`, `LANSettings`, `LANStatus`, `LANFollowRequest`, `LANAuditEntry`) moved from `adapters/lan/{lan-common,lan-collab}.ts`, which now re-export them (same names, same server-safe `lan-common`).
- Adapter: `apps/data-navigator/src/adapters/collab/index.ts` binds native LAN transport (`adapters/lan/lan-collab`), auth enforcement (`adapters/auth/dashboard-access`), runtime mode, `next/navigation`, desktop app commands, `collab-hub-store`, `data-store` counts, telecom cache counts, DuckDB, CSV exporter and `shared/id`. Each port is resolved per call so a partial module mock never fails at import. Importing the adapter installs the host and the visualization host adapters.
- Forwarding shims (each `import "@/adapters/collab"` then re-exports from `@dn/collaboration/ui`): every file under `features/collaboration/{components,hooks,screens}`, `lib/{approval-export,room-actions,room-provider,use-lan}.ts`, `collab/collab-hub-crdt.ts`.
- Two module-level LAN snapshots (`use-lan`, `PresenceBar`) were seeded eagerly at import; they now seed on first read so evaluating the package never touches the host.
- Authorization is unchanged: join approval still posts to `/api/guest/*` with the same bodies, `canMutateLAN`/`sessionRole`/permission checks still gate approval, annotations and clearing audit, all fed by the app's `useDashboardAccess`. No enforcement code moved; the package only reads `CollaborationAccess`.
- Tests: the suites that mocked package internals moved to `packages/collaboration/tests/ui/` (`useAnnotations`, `room-provider`, `hooks`, `tab-collab-search-dialog`) and configure the host through `createTestHost()` (`host-fixture.ts`) instead of `vi.mock`; the package vitest config gained `globals` and `clearMocks` to match the app. The remaining app suites only mock adapter-level modules (retargeted from `@/platform/*` shims to `@/adapters/*`).

## 5. Verification (T056)

| Check | Result |
| --- | --- |
| `pnpm --filter @dn/collaboration build` / `typecheck` / `test` | pass (12 files / 113 tests) |
| App vitest `tests/features/collaboration tests/features/dashboard-shell tests/features/settings tests/platform/collab tests/features/collaboration-migration-compat.test.ts` | pass (34 files / 244 tests in the final run) |
| Mixed-import identity: `tests/features/collaboration-migration-compat.test.ts` | pass: `ydoc`, `acquireRoomDoc`, `acquireRoom`, `useCursorChatStore` identical across old/new paths; one annotation write per call |
| Rollback rehearsal: `tests/features/migration-rollback-rehearsal.test.ts` | pass: a synthetic legacy-shaped Yjs update (comments, hub annotation, audit) replays into the live app doc and normalizes through the package; new comment/annotation/audit/approval writes are then read back by a raw legacy-shaped Yjs reader with the frozen root names (`comments`, `changes`, `chat`, `collabhub:annotations|approvals|audit`); frozen keys `collab:username`, `collab-hub-store`, `audit:events` asserted |
| Authorization enforcement | not re-run end to end (no real session); code path unchanged and covered by `tests/features/collaboration/JoinRequestDialog.test.tsx` (moderation gating, `/api/guest/*` bodies) and package `components.test.tsx` |
| `tooling/tests/collaboration-declarations.test.mjs` | pass |
| Built consumer: `@dn/collaboration built CRDT and client entrypoints` in `external-portability.test.mjs` | 3/3 pass, extended: host entrypoint executes (ESM+CJS) and routes to the injected host; `host`/`ui` carry `"use client"`; every dist file imports only declared packages, no `@/`, no native runtimes |
| App typecheck (`tsc --noEmit -p apps/data-navigator`) | clean |
| `check:architecture` | pass (3 pre-existing advisory warnings, none in this slice) |
| `check:deps` | 2 pre-existing errors (`desktop-bridge.d.ts`, `better-sqlite3-multiple-ciphers`), none in this slice |
| Not performed | real IndexedDB reopen (no `fake-indexeddb` in the workspace; rehearsal operates on the exact Yjs updates y-indexeddb replays); real two-peer LAN session; packaged Tauri check |
| Dashboard-shell "5 failing tests" (`useRuntimeMode` mock, `cursor-pointer`) | not reproducible after the shell mocks and package builds settled: all 17 files / 86 tests pass; they were never caused by the collaboration moves (observed before them, shell/UI-owned) |

## 6. Rollback

Revert the working-tree diff for `packages/collaboration` (src/{crdt,client,host,ui,model/lan.ts}, manifest, tsdown config, tests), `apps/data-navigator/src/adapters/collab`, the shim files in §4/§4b, the `adapters/lan/{lan-common,lan-collab}.ts` type re-exports, the compat/rehearsal tests and the appended portability suites; restore the removed `tests/features/collaboration/**` suites from `bfb0284`. IndexedDB names, Yjs doc structure, storage keys and token semantics are unchanged (the rehearsal asserts this in both directions), so pre- and post-slice rooms reopen with no conversion.

## 7. Lead Follow-Ups

1. `transpilePackages` / `@source` for `@dn/collaboration` are already applied by the lead.
2. Build `@dn/collaboration` (and `@dn/visualization`, `@dn/storage`) before app tests/typecheck in CI ordering.
3. Dependency-cruiser: allow `@dn/collaboration` → `@dn/storage`, `@dn/visualization`, `qrcode`, `motion`, `lucide-react`, `@tanstack/react-virtual`, `sonner`; keep the no-app/native rule.
4. Contraction (T056 tail): retarget consumers (`dashboard-shell`, `desktop`, `telecom`, `settings`, `app/dashboard/collaborative`) from `@/features/collaboration/*` and `@/platform/collab` to `@dn/collaboration/ui|client|crdt` plus `import "@/adapters/collab"` once from the app entry, then delete the shims. Not done here: consumers in desktop/telecom/dashboard-shell belong to other workers.
5. `useDashboardAccess`-typed `CollaborationAccess` is structural; if the auth adapter's shape changes, the adapter fails typechecking rather than the package.

## 8. Contraction Closeout (T056)

- Removed `src/features/collaboration/**` and `src/platform/collab/**` (all forwarding-only). Consumers import `@dn/collaboration/{ui,client,crdt}` directly; the two default-export screen shims were replaced by `import { CollaborationScreen, RoomProvider } from "@dn/collaboration/ui"` in the route page and a lazy `import("@dn/collaboration/ui").then(...)` in `composition/desktop/core/app-registry.tsx`.
- Host install: each removed shim had done `import "@/adapters/collab"` as a side effect, which configured the host. Replaced by one import in the app entry `src/composition/install-hosts.ts` (loaded by `app/dashboard/layout.tsx`), as planned in §7. The eight app test files that exercise collaboration hooks without a shim chain now import `@/adapters/collab` explicitly. No files were retained.
- `collaboration-migration-compat.test.ts` keeps the write-once annotation check; `migration-rollback-rehearsal.test.ts` passes (synthetic room state only).
- Verification: `pnpm --filter @dn/collaboration run test` 12 files / 113 tests pass; app `tests/features` 214 files / 3504 tests pass; `node --test tooling/tests/collaboration-declarations.test.mjs` passes; `tooling/tests/{source-copy-build,pack-validation,external-portability,package-boundaries}` pass (151/151 run serially; closure expectations updated for `@dn/storage`, `@dn/visualization`, `@dn/analytics`). Authorization enforcement stays in `adapters/auth`/`adapters/lan` and is unchanged. Rollback rehearsal is synthetic only.
