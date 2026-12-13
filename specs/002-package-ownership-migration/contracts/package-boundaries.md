# Package and Runtime Boundary Contract

## Public Package Interfaces

- Consumers import declared package exports, never app paths or another package's private source paths. Expose only used interfaces; avoid blanket barrel exports that pull browser/native implementations into pure entrypoints.
- Preserve existing public imports during the compatibility period. Existing JS/CJS/declaration outputs must continue to resolve according to each manifest. Test built distributions in an external consumer, not only source aliases.
- Separate pure contracts/math from browser/client UI using the package's existing entrypoint conventions. Preserve client directives, peer dependencies, tree-shaking behavior and module initialization identity. Moving components must not instantiate duplicate React/Zustand/ECharts contexts.
- New telecom ownership uses existing workspace generator conventions and portability gates; it must not import the product app.

## Runtime Ports

Reuse current interfaces wherever possible. Only introduce an injected port where an actual host crossing requires it: query execution, storage, chat/native commands, file saving or worker construction. Declare dependencies at construction/provider boundaries and retain lifecycle ownership there. Do not add generic service lookup, transport abstraction layers, or speculative alternate hosts.

Portable packages cannot import Electron, Tauri runtime APIs, native database/model bindings, or Node runtime builtins. App adapters own those integrations in the correct environment; renderer adapters must still obey renderer restrictions. Native execution remains in Rust. Shared code must not circumvent validation, authorization, SQL guards, capability checks or error handling during relocation.

## Existing Wire and Lifecycle Contracts

Preserve native command names, payload fields, validation, return/error shapes, revision/conflict semantics, event ordering and cancellation. `operations-chat-client.ts` is an existing model for an injectable invoker. Maintain one leading system-message behavior and existing skill/tool workflow by keeping native AI execution intact; this migration does not change prompts or budgets.

Chart worker contracts preserve request/result/error/cancel messages, transferable handling, disposal, fallback and emitted asset URL behavior. The app constructs the host worker or supplies the existing factory seam; package code does not navigate relative paths into app source.

Plugin identifiers, contribution order, enabled/disabled behavior, missing-service errors, activation rollback and reverse-order cleanup remain unchanged. App composition supplies product registrations; reusable packages contribute through existing plugin-sdk surfaces.

## Transitional Identity and Removal

Compatibility modules reexport the canonical implementation and instance. They do not copy logic, register persistence again or create independent caches. A mixed-import test must prove shared state identity and a single observable write/action. HMR, unmount/remount, cancellation and failed activation must release listeners/workers according to existing semantics.

Before deleting an old path: confirm no active imports, dynamic strings, test mocks, generator templates, aliases, CSS globs, worker URLs, build manifests, package exports or dependency exceptions require it. Historical specification text may mention retired paths. Delete `features` and `platform` only after this gate holds for all their responsibilities.
