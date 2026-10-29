# @dn/collaboration

Independently buildable, portable collaboration capability package.

Provides collaboration models, participant presence, permissions, comment threads, activity streams, and composition UI (`CollaborationWorkspace`).
Runtime services are injected via the `CollaborationServices` interface (Inversion of Control), enabling integration with LAN hubs, Yjs, WebSockets, or mock local adapters without native runtime coupling.

## Production room activity

`@dn/collaboration/model` provides plain room record normalization, command preparation, and activity calculations without loading the package's React workspace UI. The host's `features/collaboration/lib/room.ts` converts Yjs maps to plain JSON and passes them to `normalizeRoomComment`, `normalizeRoomChange`, and `normalizeRoomChat`; `use-room-records.ts` subscribes to the live Yjs arrays and supplies those view models to the production screen. The screen passes them to `contributionCounts` and `hourlyActivity`. The host's `room-actions.ts` writes prepared comment, reply, chat, and change records to Yjs maps, and keeps CRDT document lifecycle and transactions local. The package has no Yjs, browser storage, LAN transport, or DuckDB dependency.

Contribution counts include authored comments, replies, and chat messages. The first occurrence determines the displayed name and color; reply-only authors use `#64748b`. Activity uses 24 local-hour buckets and ignores invalid or nonpositive timestamps. The host's room-action regression tests and the package's room-activity tests cover these semantics.

## Production integration status

The production `/dashboard/collaborative` screen remains in the Data Navigator host. Its Yjs room lifecycle, IndexedDB hydration, awareness, LAN invitation and presence, authorization, DuckDB and telecom cache statistics, report annotations, approvals, audit trail, desktop commands, and UI are still host-owned. The package's generic `CollaborationWorkspace` does not implement those workflows and is not a drop-in replacement for that screen. Full screen extraction needs a typed host adapter for those capabilities and parity tests that exercise the route and desktop entry points.
