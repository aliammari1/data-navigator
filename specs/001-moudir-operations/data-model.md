# Data Model: Moudir Operations Chat

Date: 2026-12-04. Companion to [plan.md](plan.md) and [contracts/operations-chat.md](contracts/operations-chat.md).

All persisted entities live in the existing local `chat.db` owned by `src-tauri/src/chat.rs`. TypeScript mirrors are portable DTOs (`@dn/analytics` for result/metric descriptors, `@dn/ai-assistant` for scope/artifact contracts); telecom formulas stay in `apps/data-navigator/src/features/telecom/lib/`. Identifiers are UUIDv7 strings unless stated. Timestamps are integer milliseconds UTC. Every JSON column carries an explicit `"v"` field.

## Storage migration baseline

`chat.db` currently creates tables with `CREATE TABLE IF NOT EXISTS` and adds columns ad hoc (`parts`, `dataset_id`); it has no version marker. Slice 1 introduces a `PRAGMA user_version` ladder in `open_chat_db`:

- `0 → 1`: record the existing shape (no-op after the current idempotent column checks).
- `1 → 2`: result/provenance tables (Slice 1–2).
- `2 → 3`: conversation scope and turn scope (Slice 3).
- `3 → 4`: investigations and findings (Slice 4).
- `4 → 5`: briefs and actions (Slice 5).
- `5 → 6`: saved analyses and refresh runs (Slice 6).

Each step runs in one `BEGIN IMMEDIATE` transaction and only adds tables, columns, or indexes. A binary that finds `user_version` above its highest known step opens the database read-only for chat history and disables new-feature writes with a visible explanation (rollback rule in plan.md).

## Entities

### OperationalScope (value object, JSON)

Frozen description of what one analysis ran against. Stored inline (as `scope_json`) on turns, results, findings, and saved analyses; never referenced by mutable pointer.

| Field | Type | Rules |
| --- | --- | --- |
| `v` | `1` | Schema version |
| `datasetId` | string | Registered dataset id |
| `datasetGeneration` | string | Content generation recorded by `duckdb_engine.rs` at successful registration/replacement; changes on any replace |
| `period` | `{ start: string; end: string; timezone: string }` | ISO local dates, end exclusive; timezone from the report spec, else explicit user choice, never machine locale silently |
| `comparison` | `{ rule: "none" \| "previous-period" \| "previous-day" \| "same-day-last-week" \| "custom"; start?: string; end?: string }` | Comparison dates derived from `rule` by existing period utilities; `custom` requires explicit dates |
| `population` | string | Population id from the metric catalog (e.g. all transactions, business-channel transactions) |
| `filters` | `Array<{ dimensionId: string; op: "in" \| "not-in"; values: string[] }>` | Only catalog dimensions; raw column filters are not allowed here |
| `specFingerprint` | string | SHA-256 of the canonical active telecom spec content, not its version label |
| `metricVariants` | `Record<metricId, variant>` | Set only by explicit user choice; absent until the user answers the variant clarification |

Validation: `period.start < period.end`; filters reference dimensions supported by every selected metric; `datasetGeneration` must equal the live generation for new computation (historical results keep theirs).

### BusinessMetric (catalog, not persisted per row)

Compiled at turn preparation from `active-telecom-spec.ts`, `telecom-spec-schema.ts`, `status-definitions.ts`, and pure recipe builders extracted from `queries.ts`.

| Field | Type | Rules |
| --- | --- | --- |
| `id` | `"volume" \| "successful-transactions" \| "successful-amount" \| "success-rate"` | Stable across releases |
| `variant` | string | Distinguishes differing existing rules (e.g. `kpi-normalized`, `channel-voucher-aware`); never merged silently. No default variant: when several apply, the user chooses, and the choice is stored as `OperationalScope.metricVariants` |
| `definitionFingerprint` | string | Hash of the compiled recipe text and parameters |
| `labelFr`, `synonymsFr` | string, string[] | Synonyms used for matching only; "revenu"/"chiffre d’affaires" is not a synonym of `successful-amount` |
| `unit` | `"count" \| "currency" \| "ratio"` | Currency carries `currencyCode` or `"unknown"` |
| `population`, `denominator`, `exclusions` | string, string?, string[] | French descriptions shown in “Voir le calcul” |
| `dimensions` | `Array<{ id: string; labelFr: string; kind: "business-channel" \| "raw-column" \| "time" }>` | Only supported breakdowns; business channel ≠ raw `CHANNEL` |
| `nullRule`, `zeroDenominatorRule` | enums | `success-rate` with zero denominator → unavailable with reason, never 0 |

### MetricRecipe (per-turn, in memory in the runtime)

Registered by the renderer for one `(conversationId, turnId, scopeRevision)`; discarded at turn end.

| Field | Type | Rules |
| --- | --- | --- |
| `handle` | string | Opaque, unguessable per turn |
| `metricId`, `variant`, `definitionFingerprint` | from catalog | |
| `dimensionId` | string \| null | |
| `sql` | string | Single read-only `SELECT` over the scope’s dataset view; parameters bound, never interpolated |
| `params` | JSON array | Period bounds, filter values |
| `scope` | OperationalScope | Frozen |

The runtime rejects a recipe whose `scope.datasetGeneration` no longer matches the registered dataset.

### VerifiedResult (table `analysis_result`, immutable)

| Column | Type | Rules |
| --- | --- | --- |
| `id` | TEXT PK | Returned to the model only after commit |
| `source_kind` | TEXT | `verified-metric` \| `report-snapshot` \| `raw-sql` (unverified business meaning, labelled) |
| `metric_id`, `metric_variant`, `definition_fingerprint` | TEXT | Null for `raw-sql` |
| `dimension_id` | TEXT NULL | |
| `scope_json` | TEXT | OperationalScope |
| `fields_json` | TEXT | `Array<{ id; labelFr; unit; role: "dimension" \| "measure" }>` |
| `rows_json` | TEXT | ≤ 500 rows and ≤ 1 MiB serialized |
| `row_count_total` | INTEGER | Rows before truncation |
| `truncated` | INTEGER | 0/1; truthful |
| `completeness_json` | TEXT | Incomplete days, unequal comparison coverage, mixed currency, null categories |
| `query_text` | TEXT | Executed SQL with parameter placeholders (for “Voir le calcul”) |
| `created_at` | INTEGER | |

Never updated. Uniqueness for reuse: `(definition_fingerprint, dimension_id, scope hash)`; an identical request may return the existing id.

### ResultReference (table `analysis_result_ref`)

| Column | Type | Rules |
| --- | --- | --- |
| `result_id` | TEXT FK → `analysis_result(id)` | `ON DELETE RESTRICT` |
| `owner_kind` | TEXT | `message` \| `pin` \| `brief` \| `finding` \| `refresh-run` |
| `owner_id` | TEXT | |
| PK | `(result_id, owner_kind, owner_id)` | |

Deleting a conversation removes its `message` references in the same transaction as `chat_history_delete`; results with no remaining reference are garbage-collected afterwards. A pin, brief, or finding keeps its result alive.

### ChartArtifact (message part, JSON in `chat_message.parts`)

`ChartPart` gains a discriminated `source`:

```ts
type ChartSource =
  | { kind: "verified-result"; resultId: string; xFieldId: string; yFieldIds: string[] }
  | { kind: "legacy-dataset"; datasetId: string | null; x: string; y: string; aggregate: string } // existing parts, read-only path
  | { kind: "explicit-synthetic"; rows: Record<string, unknown>[] }; // model-supplied, labelled "Données illustratives"

interface ChartPart {
  kind: "chart";
  v: 2;              // absent → legacy shape, mapped to legacy-dataset on read
  source: ChartSource;
  presentation: { chartType: string; title: string; sort?: "asc" | "desc"; limit?: number; palette?: string };
}
```

Presentation edits mutate only `presentation`. Sort/limit over a truncated result require a new result (see contract). Pins copy `{ resultId, presentation }` into dashboard history and add a `pin` reference.

### ConversationScope (table `chat_conversation_scope`)

| Column | Type | Rules |
| --- | --- | --- |
| `conversation_id` | TEXT PK FK → `chat_conversation` `ON DELETE CASCADE` | |
| `revision` | INTEGER | Incremented on every edit; writes require the expected revision |
| `scope_json` | TEXT | Current editable OperationalScope (may be partial before first run) |
| `status` | TEXT | `active` \| `unavailable` (dataset removed / generation unknown) |
| `updated_at` | INTEGER | |

### TurnScope (column `chat_message.scope_json`, assistant messages)

The OperationalScope and `scopeRevision` frozen when the turn started. A late response is persisted against this, never the current conversation scope.

### Investigation (table `investigation`) and Finding (table `finding`, `finding_event`)

| Investigation column | Rules |
| --- | --- |
| `id`, `conversation_id` (FK, `ON DELETE SET NULL`), `objective_fr`, `scope_json`, `status` (`ouverte` \| `en-pause` \| `close`), `created_at`, `updated_at` | Survives conversation deletion when referenced by a brief |

| Finding column | Rules |
| --- | --- |
| `id`, `investigation_id` FK, `kind` (`constat` \| `hypothese`), `statement_fr`, `status` (`etabli` \| `a-verifier` \| `contredit` \| `abandonne`), `next_check_fr`, `revision` | `constat` requires ≥ 1 evidence result with compatible scope; `hypothese` can never be `etabli` without evidence that distinguishes cause from correlation |

`finding_event (finding_id, at, from_status, to_status, reason_fr, evidence_result_ids_json)` is append-only; the card renders current status and the history.

State transitions: `a-verifier → etabli | contredit | abandonne`; `etabli → contredit` (new evidence); `contredit` and `abandonne` are terminal but remain visible. No confidence percentages.

### Playbook (bundled skill metadata, not persisted)

Front matter in `src-tauri/skills/<id>/SKILL.md`, loaded by `moudir_skills.rs`:

| Field | Rules |
| --- | --- |
| `id` | `bilan` \| `ecarts` \| `qualite` \| `passation`; slash command `/<id>` |
| `requiredScope` | Fields of OperationalScope that must be set |
| `allowedTools` | Subset gate for the existing availability mechanism |
| `requiredEvidence` | e.g. `ecarts` needs a comparison result per metric |
| `outputSections` | Ordered French section ids |
| `stopWhen` | All required sections filled or explicitly marked unavailable |

### OperationsBrief (tables `brief`, `brief_revision`, `brief_action`)

| Table | Columns / rules |
| --- | --- |
| `brief` | `id`, `title_fr`, `source_conversation_id` (`ON DELETE SET NULL`), `current_revision`, `created_at`, `updated_at` |
| `brief_revision` | `brief_id`, `revision`, `author` (`user` \| `model-proposal`), `content_json` (sections: situation, impact, faits vérifiés, points ouverts; claims carry `resultId` or `hypothesis: true`), `created_at`. Append-only |
| `brief_action` | `id`, `brief_id`, `text_fr`, `owner_label` (local text), `status` (`a-faire` \| `en-cours` \| `fait`), `revision`, `updated_at` |

A model proposal is stored as a new revision only when `expectedRevision` matches; otherwise it is kept as a pending proposal the user can merge. Actions are never overwritten by proposals.

### SavedAnalysis (table `saved_analysis`) and RefreshRun (table `refresh_run`)

| SavedAnalysis column | Rules |
| --- | --- |
| `id`, `title_fr`, `source_family_id`, `metric_requests_json` (metric/variant/dimension list), `period_rule_json` (absolute or rolling), `definition_fingerprint`, `baseline_result_ids_json`, `refresh_enabled` (0/1), `last_run_id`, `created_at` | `source_family_id` is set only by explicit user binding at import |

| RefreshRun column | Rules |
| --- | --- |
| `id`, `saved_analysis_id`, `target_generation`, `definition_fingerprint`, `status` (`en-attente` \| `en-cours` \| `termine` \| `echoue` \| `incompatible` \| `annule`), `result_ids_json`, `diff_json`, `error_fr`, `started_at`, `finished_at` | UNIQUE `(saved_analysis_id, target_generation, definition_fingerprint)` gives duplicate suppression |

Runs in `en-attente` resume after unlock while the app is open. Adoption into a brief or pin creates a new brief revision or pin; the original snapshot and manual edits are untouched.

### SourceFamily (table `source_family`)

`id`, `label_fr`, `schema_signature` (ordered column names and types), `created_at`; dataset registrations reference it through `dataset_source_family(dataset_id, generation, source_family_id)`. Compatibility = equal `schema_signature`; mismatch produces a run with status `incompatible`.

## Relationships

```text
chat_conversation 1─1 chat_conversation_scope
chat_conversation 1─* chat_message (scope_json frozen per assistant turn)
chat_message ─(parts)→ ChartPart ─→ analysis_result
analysis_result 1─* analysis_result_ref ←─ message | pin | brief | finding | refresh-run
investigation 1─* finding 1─* finding_event ─→ analysis_result
brief 1─* brief_revision, 1─* brief_action; claims ─→ analysis_result
saved_analysis 1─* refresh_run ─→ analysis_result
source_family 1─* dataset_source_family; saved_analysis *─1 source_family
```
