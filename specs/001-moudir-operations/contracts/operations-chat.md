# Contracts: Moudir Operations Chat

Date: 2026-12-04. Entities are defined in [data-model.md](../data-model.md). Three boundaries are covered here: model-facing tools (the Rig tool list in `ai_runtime.rs`), Tauri commands (`src-tauri/src/lib.rs` registration, typed clients in `src/platform/chat/`), and renderer store APIs (`moudir-chat-store.ts`). Every DTO is camelCase JSON with `v`. TS/Rust parity is enforced by shared JSON fixtures under `apps/data-navigator/tests/platform/fixtures/operations-chat/`, which both test suites deserialize.

## 1. Model-facing tools

These are added next to the existing tools (`read_skill`, `get_report_context`, `search_knowledge`, `read_knowledge`, `list_datasets`, `select_dataset`, `get_schema`, `run_sql`, `profile_column`, `make_chart`, `export_document`, `request_clarification`). The existing gating stays in place: tools stay hidden until their skill is read, and the reserved final step has no tools.

### `list_metrics`

Input: `{}`. Output: catalog entries registered for this turn.

```json
{ "scope": { "datasetId": "ds_x", "period": { "start": "2026-12-03", "end": "2026-12-04", "timezone": "Africa/Tunis" }, "comparison": { "rule": "previous-day" } },
  "metrics": [ { "handle": "m_7f…", "metricId": "successful-amount", "variant": "channel-voucher-aware", "labelFr": "Montant réussi", "unit": "currency", "currencyCode": "TND", "dimensions": [ { "id": "business-channel", "labelFr": "Canal métier" } ] } ] }
```

### `evaluate_metric`

Input:

```json
{ "metric": "m_7f…", "dimension": "business-channel", "compare": true, "sort": "desc", "limit": 10 }
```

`metric` must be a handle from `list_metrics`. `dimension` must be listed for that metric. `limit` is between 1 and 50, and `sort` is `asc` or `desc`. No free-text SQL, column names, or values are accepted.

Output: `{ "resultId", "fields", "rows" (≤ 50 per page), "rowCountTotal", "truncated", "completeness", "definition": { "labelFr", "population", "denominator", "exclusions" } }`.

Errors, which the model sees as French text with a corrective hint:

| Code | Meaning |
| --- | --- |
| `unknown-metric` | The handle was not registered for this turn. |
| `unsupported-dimension` | The dimension is not offered for this metric. |
| `stale-generation` | The dataset was replaced after the scope was frozen. The analysis must be relaunched. |
| `definition-unavailable` | The spec has no rule for this metric in this report. Ask for clarification. |
| `variant-required` | Several reviewed rules apply and the scope has no `metricVariants` choice. Includes the candidate variants with their French definitions; the model must call `request_clarification` with them. There is no default. |
| `zero-denominator` | Returned as a row value `null` with `completeness.reason`, never `0`. |

### `make_chart` (v2)

Input:

```json
{ "result": "r_01…", "x": "business-channel", "y": ["successful-amount"], "chart_type": "bar", "title": "Montant réussi par canal métier", "sort": "desc", "limit": 5 }
```

`x` and `y` must be field ids of that result. Measures with different `unit` values are rejected; the model must create two charts. A `sort`/`limit` that would need rows beyond a truncated result returns `needs-new-result`. Synthetic charts keep the `data` array and render as `explicit-synthetic` with an "illustrative" label. The legacy `x`/`y`/`aggregate` dataset form is still accepted for raw-data conversations, where it produces `legacy-dataset`, and is turned off once a metric catalog is registered for the turn.

### `record_finding`

Input: `{ "investigationId"?, "objectiveFr"?, "kind": "constat" | "hypothese", "statementFr", "status": "etabli" | "a-verifier" | "contredit", "evidence": ["r_…"], "nextCheckFr"?, "findingId"?, "reasonFr"? }`

Rules:
- A `constat` without evidence is rejected.
- Evidence whose scope differs from the investigation scope is rejected unless the result is a comparison result.
- A `hypothese` cannot be marked `etabli`.
- Supplying `findingId` appends a status event and never rewrites the original statement.

### `propose_brief`

Input: `{ "briefId"?, "expectedRevision"?, "sections": { "situation", "impact", "faitsVerifies": [{ "textFr", "resultId" }], "pointsOuverts": [{ "textFr", "hypothesis": true }] }, "actions": [{ "textFr" }] }`

Output: `{ "briefId", "revision" }` or `{ "pendingProposalId" }` on a revision conflict. Proposals never change existing actions' status or owner.

### Playbook invocation

`/bilan`, `/ecarts`, `/qualite` and `/passation` are parsed by the composer, not the model. The renderer sends `{ playbook: "<id>" }` with the turn. The runtime loads only that skill body and its references, then restricts tools to its `allowedTools`. When `requiredScope` is incomplete, it emits a single `request_clarification` before any computation.

## 2. Tauri commands

All commands require the existing unlocked session. Each one returns `Result<T, String>`, and the French error text is safe to show.

| Command | Input | Output | Notes |
| --- | --- | --- | --- |
| `moudir_register_turn_recipes` | `{ conversationId, turnId, scopeRevision, scope, recipes: MetricRecipe[] }` | `{ handles: string[] }` | Rejects a non-`SELECT` statement, more than one statement, or a mismatched `datasetGeneration`. Scoped to the turn and cleared when the turn ends or is cancelled. |
| `analysis_result_get` | `{ resultId, page?: { offset, size ≤ 500 } }` | `VerifiedResult` | Renderer only. Never runs SQL. |
| `chat_scope_get` / `chat_scope_set` | `{ conversationId }` / `{ conversationId, expectedRevision, scope }` | `{ revision, scope, status }` | `set` returns `revision-conflict` when the revision is stale. |
| `investigation_get` | `{ investigationId }` | Investigation with its findings and events | |
| `brief_list` / `brief_get` | `{}` / `{ briefId }` | Briefs, or the current revision with actions and pending proposals | |
| `brief_save_revision` | `{ briefId, expectedRevision, content }` | `{ revision }` or `revision-conflict` | Records a user edit. |
| `brief_action_update` | `{ actionId, expectedRevision, ownerLabel?, status? }` | `{ revision }` | |
| `brief_export` | `{ briefId, format }` | `{ path }` | Reuses the existing document exporter. Runs only on an explicit user action. |
| `saved_analysis_create` / `saved_analysis_set_refresh` | `{ fromResultIds, titleFr, sourceFamilyId, periodRule }` / `{ id, enabled }` | `SavedAnalysis` | |
| `source_family_bind` | `{ datasetId, generation, sourceFamilyId \| { create: labelFr } }` | `{ compatible: boolean, reasonFr? }` | Called from the import UI. Never inferred. |
| `refresh_on_import_committed` | `{ datasetId, generation }` | `{ runIds: string[] }` | Called directly by `import-pipeline.ts` after a successful commit. Idempotent through the unique run key. |
| `refresh_run_list` / `refresh_run_cancel` | `{ savedAnalysisId }` / `{ runId }` | Runs, or the run with `annule` status | |
| `refresh_adopt` | `{ runId, target: { briefId } \| { pinId } }` | `{ revision } \| { pinId }` | Creates a new revision or pin and never overwrites existing ones. |

The existing `chat_history_delete` removes `message` result references and the conversation scope in the same transaction, then garbage-collects results that no longer have any reference.

## 3. Renderer APIs

These are direct calls on the store or service. No event-driven orchestration is used.

```ts
// moudir-chat-store.ts
setScope(conversationId: string, patch: Partial<OperationalScope>): Promise<ScopeState>; // optimistic, revision-checked
startTurn(text: string, options?: { playbook?: PlaybookId; selection?: ChartSelection }): Promise<void>; // freezes scope, compiles + registers recipes
applyChartPresentation(messageId: string, partIndex: number, presentation: ChartPresentation): void; // no SQL, no model call
pinChart(messageId: string, partIndex: number): Promise<string>; // copies { resultId, presentation }

// features/telecom/lib (pure)
compileMetricCatalog(spec: TelecomSpec, scope: OperationalScope): { metrics: BusinessMetric[]; recipes: MetricRecipe[] };
specFingerprint(spec: TelecomSpec): string;
```

`ChartSelection` is defined as `{ resultId, fieldId, value, action: "comparer" | "decomposer" | "expliquer" | "voir-calcul" }`. It is shown as a chip above the composer before it is sent.

## 4. Invariants checked by tests

1. Any number in a chart, table, brief claim or finding resolves to a `VerifiedResult` row, unless the chart is `explicit-synthetic` and labelled as such.
2. A result's `scope_json` is the scope in force when its turn started, and never the global report period.
3. Editing a presentation runs no query and starts no model turn.
4. A model-facing tool never accepts SQL or column text for business metrics.
5. Each saved analysis and target generation gets at most one refresh run.
6. The system prompt contains exactly one system message, at index 0.
