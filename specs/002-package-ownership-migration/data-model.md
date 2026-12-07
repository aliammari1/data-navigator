# Migration Model and Persistence Invariants

No new business schema is introduced. These records describe migration evidence; they are documentation/test artifacts, not new production tables.

## Migration Slice

Fields: capability name, source modules, target owner, public exports, consumers, dependencies, runtime services, persisted readers/writers, baseline revision, synthetic fixtures, validation evidence, rollback diff/commit range, compatibility paths, contraction status.

States: inventoried → expanded → consumers migrated → verified → contracted. A failed verification returns to expanded or rolls back the slice. Contraction requires zero remaining old-path consumers and passing affected package/product checks. Retrying a move must not create a second store or registration.

## Capability and Host Binding

Capability fields: stable identifier, authoritative package, supported entrypoints, owned state, declared dependencies and plugin contributions. Host binding fields: capability, required service, implementation, supported environment, lifecycle/disposal owner, unsupported-capability behavior. Resolve bindings at composition time and inject them; do not add a runtime service lookup inside business logic.

## Compatibility Path

Fields: old entrypoint, canonical entrypoint, remaining consumers, identity expectations, removal gate. Old and new imports share the same object/store/module instance and disposal owner. A compatibility module may forward exports but must not initialize a second implementation.

## Persisted Records and Reader/Writer Inventory

| Existing record family | Readers/writers to trace in each slice | Frozen invariants |
| --- | --- | --- |
| Datasets, folders, settings, desktop, shell, dashboard history | Capability stores → existing persistence helpers → host storage adapter | Keys, versions, IDs, serialization, hydration ordering and write/error semantics |
| Chart/widget registry | Formulator/chart stores and consumers → same canonical store | `formulator-widget-registry-v1`, widget identity, pinning and ownership |
| Telecom session/context | Telecom session/context stores and report consumers | Existing session/context keys, version and report interpretation |
| Conversations, messages, rich parts | Assistant stores → chat command adapter → Rust `chat.rs` | `chat.db`, table/column names, serialized parts, message ordering and conversation identity |
| Scopes, analysis references/results, investigations/findings, briefs/actions, source families, saved analyses, refresh runs | Operations UI/services → operations-chat-client → Rust `chat.rs` | Record IDs, relationships, revisions, evidence and refresh transitions |
| Settings/audit/analytics snapshots | Host settings clients → Rust `settings.rs` | Existing keys, historical snapshot meaning and restore behavior |
| Collaboration/session state | Collaboration/auth stores, transport and persistence adapters | Room namespaces, cookie/token semantics, access checks, identity and cleanup |

Examples of frozen keys from the current source include `data-navigator-datasets`, `data-navigator-folders`, `data-navigator-settings`, `data-navigator-settings-backup`, `data-navigator-desktop`, `data-navigator-shell`, `data-navigator-dashboard-history`, `theme`, `telecom-session-context-v1`, `app-context-v1`, and `formulator-widget-registry-v1`. Inventory store-local keys too, including `telecom-session-v1`; the central registry is not exhaustive. Preserve `dn_guest_session`, IndexedDB `dn-room-<id>` namespaces, and `dn-session`/`dn-invite` token types.

`platform/storage/drizzle-storage.ts` uses a synchronous localStorage working copy with SQLite backup restoration when missing. Preserve precedence when both exist, hydration timing, failure handling and write count. Test with both present, one missing, and restart during hydration. Use only synthetic fixtures; never record real tokens or customer data.

Shared analytical contracts are canonicalized in analytics without altering serialized field names, optionality, discriminants or runtime validation. Verify actual parity before replacing declarations; any semantic discrepancy must preserve existing consumer behavior rather than silently coercing values.
