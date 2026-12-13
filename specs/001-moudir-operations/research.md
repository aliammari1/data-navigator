# Research and Decisions: Moudir Operations Chat

Date: 2026-12-04. Scope: design research only; no production changes or new dependencies. Repository findings were inspected directly; one read-only planning agent examined metric/import ownership. Prior-turn web research used Exa and Agent Reach.

## 1. Preserve the existing product and runtime

**Decision**: Extend the active Next renderer and Tauri/Rust chat runtime. Keep ECharts, DuckDB, SQLite, Rig, Tantivy, YAML skill parsing, local inference, and the existing chronological timeline. No agent framework, graph database, new chart engine, or monitoring daemon.

**Rationale**: `src-tauri/src/ai_runtime.rs`, `src/platform/chat/chat-session-client.ts`, and `src/features/data-formulator/store/moudir-chat-store.ts` already implement tool calls, streaming, progressive skills, cancellation, and rich message parts. The checkout contains a large in-progress Tauri migration; older comments and AGENTS descriptions still mention Electron. Native imports must remain at runtime edges.

**Alternatives considered**: Replacing the assistant or adopting another vendor agent stack would multiply ownership and obscure the observed failure modes. Replacing ECharts with Data Formulator’s chart engine is unnecessary to adopt result-linked editing.

## 2. Fix provenance before adding intelligence

**Decision**: Bind immutable dataset generation, definition fingerprint, exact period/timezone, filters, population, and computation timestamp at result creation. Reject cached results whose identity does not match the requested scope.

**Evidence**: `SQLiteAnalyticsSnapshot` in `telecom/lib/analytics-sqlite-snapshot.ts` has no computation period, active-spec fingerprint, or dataset generation. `moudir-report-context.ts` caches by table name and attaches the current `useTelecomTimeStore.periodRange` after fetching the cached snapshot. `use-telecom-analytics.ts` query identity lacks spec fingerprint and content generation.

**Rationale**: A correct number labelled with the wrong period is still an incorrect operational answer. Reopened conversations cannot use a mutable global filter as historical evidence.

**Alternatives considered**: Adding timestamps alone or changing cache expiry cannot prove that the data was computed under the displayed scope. Legacy snapshots remain readable with unknown provenance and cannot serve as current verified results until recomputed.

## 3. Reuse metric builders; preserve differences explicitly

**Decision**: Keep business formula ownership in the existing telecom calculation layer. Extract pure recipe-building functions where needed from `telecom/lib/queries.ts`; derive catalog metadata from `active-telecom-spec.ts`, `telecom-spec-schema.ts`, and `status-definitions.ts`. Add definition variants and applicability where sections differ. Generic result/context contracts may live in portable `@dn/analytics` and `@dn/ai-assistant`; telecom formulas stay app-specific.

**Evidence**: `fetchKPI` uses normalized success statuses; `fetchRawCanalSummaries` uses voucher-aware business-success rules. Hourly/operator/region amounts do not necessarily apply the channel successful-amount predicate. `compileChannelDefs`, `compileCanalRulesFromSpec`, and `voucherPaymentStatusPredicates` already own classifications.

**Rationale**: The initial four business concepts must not create a false promise that all existing sections share one formula. Metric IDs are stable, variants and fingerprints distinguish definitions, and supported dimensions are explicit. Zero denominator returns an unavailable rate with a reason, not an invented zero. Currency is explicit or unknown; mixed currencies cannot be totalled without a defined conversion.

**Alternatives considered**: Copying SQL into skill Markdown or independently translating telecom rules into Rust would create two authorities. Silently reconciling differing success rules would change business behavior without authorization.

## 4. Provide a constrained metric execution boundary

**Decision**: At turn preparation, the trusted renderer compiles the supported metric recipes for the frozen scope using the existing business query builders. Register these recipes through the runtime bridge, keyed by conversation, context revision, dataset generation, and definition fingerprint. The model selects only registered metric/dimension IDs and bounded sorting/limits. Runtime resolves the handle, validates dataset identity and read-only SQL, binds parameters, executes DuckDB, and persists the resulting evidence before returning its handle.

**Rationale**: Current runtime tool dispatch is Rust while the canonical business rules are TypeScript. A small per-turn recipe registry bridges that boundary without allowing the model to invent formulas or requiring tool-driven renderer control flow. The recipe registry is not an authorization substitute: existing unlock and data-access checks apply. If a scope requires an unavailable definition, report it rather than improvising SQL.

**Alternatives considered**: Eagerly inserting all aggregates into the system prompt wastes context; arbitrary callback tools create lifecycle coupling. Reuse of an already computed matching snapshot is allowed, but it must have complete provenance and retain the same metric semantics. Raw `run_sql` remains a separate explicitly unverified-business-definition path.

## 5. Stable result handles and display-only chart edits

**Decision**: Store bounded typed result snapshots in existing local chat storage with immutable IDs. `make_chart` accepts result ID plus actual returned field IDs. Renderer uses returned rows/descriptors, not a new dataset query. Define `sourceKind` to distinguish verified results from explicitly synthetic samples and legacy dataset charts.

**Evidence**: `ChatChartArtifact` currently resolves dataset intent into SQL in the renderer. `ChartPart` persists intent/optional rows; `widget-registry.ts` and dashboard history already save snapshots and pin them. `chat.rs` persists versionable `parts` JSON and enables SQLite foreign keys.

**Rationale**: Figures cannot drift between answer, chart, and pinned snapshot. Styling can be fast without inference. Sort/limit edits reorder/slice only complete cached results; requesting a wider population or more rows than stored must create a new result.

**Alternatives considered**: Recomputing whenever a chart renders can change historical evidence. Model-authored inline data cannot be treated as verified real results.

## 6. Investigation and brief as explicit state, not a second chat

**Decision**: Persist structured investigations, findings, brief revisions, action states, and evidence references. Store concise reasoning summaries and evidence links, not hidden model reasoning as an authority. Reuse the timeline and Canvas for their views.

**Rationale**: Findings need status transitions and contradicted alternatives; editable handovers need optimistic revision checks to avoid overwriting manual changes. No probabilistic confidence badge without calibration. Owner labels are local text, not assignments sent to people.

**Alternatives considered**: Pure prose cannot reliably distinguish current findings from discarded hypotheses or preserve user-edited actions. A general ticketing/incident platform is beyond the requested feature.

## 7. Progressive playbooks with bounded outputs

**Decision**: Extend `moudir_skills.rs` and bundled skills with `/bilan`, `/ecarts`, `/qualite`, `/passation` descriptors, input requirements, tool permissions, and completion criteria. Existing workflow prerequisites and one leading system-message invariant remain. Users can invoke playbooks explicitly; implicit matching remains a suggestion unless the request clearly selects the workflow.

**Rationale**: Skills organize investigation behavior; metric recipes provide numerical correctness. Metadata loads first, selected bodies/references are retained across compaction, results remain evidence. A brief cannot claim a check passed simply because its skill was read.

**Alternatives considered**: Loading every playbook or adding arbitrary script execution increases risk and cognitive load without improving the core workflow.

## 8. Refresh only on explicit compatible import relationships

**Decision**: Add a user-bound source family/replacement relationship during import. Successful import completion calls refresh eligibility directly; jobs are deduplicated by saved-analysis ID, definition revision, target generation, and scope. Execute deterministic saved calculations first; optional investigation narrative is a separate explicit continuation. Resume pending jobs after unlock while the app is open; do not promise closed-app execution.

**Evidence**: `features/data-import/lib/import-pipeline.ts` owns `processFilePath`/`importBatch`; `platform/duckdb/upload-to-duckdb.ts` and Rust registration own import success. Existing dataset IDs and timestamps do not establish that two similarly named files represent successive revisions of the same source.

**Alternatives considered**: Filename matching or watching arbitrary store changes can refresh against unrelated data. A scheduler or external notification service is not required.

## Sources and limits

- [Snowflake Cortex Analyst](https://docs.snowflake.com/en/user-guide/snowflake-cortex/cortex-analyst): semantic definitions, verified examples, and multi-turn limitations.
- [Hex Threads](https://learn.hex.tech/docs/explore-data/threads): visible tool work, source selection, interactive result refinement.
- [incident.io investigations](https://docs.incident.io/investigations/how-investigations-work): evidence-backed hypotheses and contradiction handling.
- [Microsoft Data Formulator](https://github.com/microsoft/data-formulator): Data Threads, editable visualizations, branching and reports; repository read with Agent Reach.
- [Snowflake CoWork](https://docs.snowflake.com/en/user-guide/snowflake-cortex/snowflake-cowork): reusable workflows, artifacts, and recurring analyses.
- [Agent Skills integration](https://agentskills.io/integrate-skills): metadata-first progressive loading.

These are product-pattern references, not dependencies or proof that a local model will match those products. Product docs are generally undated; the plan does not assign invented publication dates. Actual latency and model adherence require the pinned-model evaluation in quickstart.md.
