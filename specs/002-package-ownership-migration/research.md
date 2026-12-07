# Research Decisions

Research used the current repository and a read-only package-boundary audit. No external dependency or framework is needed for this structural migration. Current operations functionality is already implemented and is preserved as baseline.

## 1. Capability ownership, not folder relocation

**Decision**: Extend existing capability packages, introducing only a telecom domain package where the domain has no current coherent owner.

**Rationale**: Visualization currently exports math utilities while substantial rendering and state live in the app. Assistant likewise has package contracts plus richer app/native behavior. Moving full responsibilities closes that split.

**Alternatives considered**: Package per existing folder would preserve accidental boundaries; one giant app package would hide coupling; a new runtime package has no demonstrated second consumer.

**Evidence**: `packages/visualization/src/index.ts`, `packages/ai-assistant/src/`, `apps/data-navigator/src/features/`, `apps/data-navigator/src/platform/`.

## 2. Reuse composition and retain runtime authority

**Decision**: Extend existing plugin registration and compose adapters in the app. Preserve Rust inference/tool execution and database authority.

**Rationale**: Existing composition already manages contributions, missing services and activation rollback. `platform/chat/operations-chat-client.ts` already has an injectable command invoker and explicit errors. A second registry or TypeScript tool loop duplicates working behavior.

**Alternatives considered**: Replacing composition or implementing a generic runtime SDK adds migration risk with no required behavior.

**Evidence**: `apps/data-navigator/src/composition/plugins.config.ts`, `feature-composition.ts` in that directory, `packages/plugin-sdk/src/registry.ts`, `apps/data-navigator/src-tauri/src/ai_runtime.rs`, `chat.rs`.

## 3. Canonical analytics definitions

**Decision**: Make analytics authoritative for shared metric/scope/result definitions; retain assistant compatibility reexports during migration after checking exact field parity.

**Rationale**: `packages/ai-assistant/src/contracts/operations-scope.ts` duplicates definitions in `packages/analytics/src/metric-contracts.ts`. Explicit dependency direction prevents a cycle and drift.

**Alternatives considered**: Keep two structurally identical contracts indefinitely; move all business types to core. Both obscure ownership. Assistant-specific conversation/workflow contracts remain assistant-owned.

## 4. Preserve storage and singleton identity

**Decision**: No schema/key migration; one canonical store/service per intended scope and forwarding-only compatibility exports.

**Rationale**: Storage hydration combines working copies and backups. Native chat persistence includes rich parts and completed operations records. Relocation alone does not justify changing stored data.

**Alternatives considered**: Dual writes or new storage prefixes introduce consistency and rollback problems unrelated to this refactor.

**Evidence**: `apps/data-navigator/src/platform/storage/storage-keys.ts`, `drizzle-storage.ts` in that directory, `apps/data-navigator/src-tauri/src/chat.rs`, `settings.rs`.

## 5. Built package and asset validation

**Decision**: Make visualization the first complete UI pilot and verify built exports, worker packaging, CSS scanning, client directives, and ECharts singleton registration before repeating the pattern.

**Rationale**: Source aliases can conceal broken distributions. `platform/viz/chart-client.ts` has a relative worker URL; worker builds emit offline assets. Next currently explicitly transpiles only three packages, and Tailwind scanning is path-sensitive.

**Alternatives considered**: Move UI first and repair packaging at the end; source-only tests. Neither proves the shipped application works.

**Evidence**: `apps/data-navigator/build-workers.mjs`, `next.config.ts`, `src/app/globals.css`, `src/platform/viz/chart-client.ts`, `src/platform/viz/save-bytes.ts`, package manifests and portability tests.

## 6. Guardrails before contraction

**Decision**: Update actual package/native boundary coverage first; baseline existing cycles and forbid new ones. Delete shims and old folders last.

**Rationale**: `.dependency-cruiser.js` includes stale package names and path-specific exceptions that will otherwise miss moved code or reject legitimate adapters.

**Alternatives considered**: Disable rules temporarily or rename folders immediately. Both remove the evidence needed for safe migration.

All planning choices are resolved. Exact per-module move lists, baseline measurements, and legacy bridge consumer counts are implementation entry checks, not claims established by this plan. The constitution remains an unratified template.
