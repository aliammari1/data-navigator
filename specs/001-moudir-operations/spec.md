# Feature Specification: Moudir Operations Chat

**Feature Branch**: `feat/tauri-migration` (existing branch retained; this feature has its own specification directory)

**Created**: 2026-12-04

**Status**: Specified; implementation not started

**Input**: User requests specification and planning of the six proposed operations-chat improvements while preserving Moudir’s identity: operational context, business metrics, verified-result charts, investigations, playbooks, and reusable operations briefs with optional refresh after import.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Trust the metric and its chart (Priority: P1)

An operations analyst asks for the top channels by volume and successful amount, receives separate accurate rankings, and changes presentation without changing the underlying calculation.

**Why this priority**: Confusion between count, money, column names, and report classifications currently causes retries and unreliable analysis.

**Independent Test**: Use a synthetic report with deliberately different volume and amount rankings. Verify both answers and charts against the known expected results.

**Acceptance Scenarios**:

1. **Given** an available business report, **When** the analyst requests volume and successful amount by business channel, **Then** the answer uses two named metrics with their units, population, period, and calculation definitions, never substituting raw channel values for report classifications.
2. **Given** a verified result, **When** the user changes chart type or visual styling, **Then** its figures and provenance stay unchanged and no new model answer is required.
3. **Given** a chart, **When** the user opens its calculation or pins it, **Then** the displayed evidence and pinned snapshot represent exactly the same result and scope.
4. **Given** an undefined revenue concept, **When** the user asks for revenue, **Then** Moudir asks a focused clarification or explicitly offers the defined successful amount; it does not relabel counts or amounts as accounting revenue.

### User Story 2 - Continue within a visible scope (Priority: P1)

An analyst sees the selected dataset, period, comparison period, metric, population, and filters, and follows up without repeating them.

**Why this priority**: Follow-ups must not silently drift to another dataset or period.

**Independent Test**: Start a scoped analysis, ask “et pour hier ?”, reopen the conversation, and compare the visible and applied scope at every step.

**Acceptance Scenarios**:

1. **Given** a selected scope, **When** the user changes only the period, **Then** other settings remain intact and the comparison period is recalculated only according to the explicitly selected comparison rule.
2. **Given** a chart point, **When** the user chooses “Expliquer cet écart” or “Décomposer par…”, **Then** the question carries that result and its scope, with the added selection visible before execution.
3. **Given** a conversation reopened after another dataset became active elsewhere, **When** the analyst resumes it, **Then** its saved scope is restored or marked unavailable, never silently replaced.

### User Story 3 - Investigate an operational change (Priority: P2)

An analyst asks why a metric changed and gets an evolving investigation with observations, affected segments, hypotheses, evidence, and next checks.

**Why this priority**: Operations requires separating measured impact from possible explanations.

**Independent Test**: Supply synthetic evidence that contradicts the initial hypothesis; verify that the investigation updates its status and retains the previous reasoning summary and evidence trail.

**Acceptance Scenarios**:

1. **Given** comparable periods, **When** the user requests an investigation, **Then** Moudir starts with the measured change and identifies contributors before proposing causes.
2. **Given** a hypothesis, **When** no evidence distinguishes correlation from cause, **Then** it remains “À vérifier”, with a specific missing check instead of a fabricated confidence percentage.
3. **Given** contradictory evidence, **When** it is added, **Then** the finding becomes “Contredit” and remains in the history without appearing as an established conclusion.
4. **Given** a running investigation, **When** the user cancels it, **Then** completed findings remain available and restarting requires an explicit continuation.

### User Story 4 - Run a familiar operational playbook (Priority: P2)

An operator invokes `/bilan`, `/ecarts`, `/qualite`, or `/passation`, sees the chosen workflow and inputs, and receives its defined output.

**Why this priority**: Repeatable operations should not require elaborate prompting.

**Independent Test**: Execute each playbook against a synthetic dataset and check its required sections, evidence, missing-input handling, and stopping condition.

**Acceptance Scenarios**:

1. **Given** `/bilan` and a complete scope, **When** it runs, **Then** it summarizes the defined metrics and significant differences with links to evidence.
2. **Given** `/qualite`, **When** required quality checks are unavailable, **Then** the output distinguishes unavailable checks from passed checks.
3. **Given** a selected playbook, **When** the user changes or cancels it, **Then** the visible workflow changes accordingly; unrelated playbooks are not loaded or run.
4. **Given** a complete answer, **When** the workflow finishes, **Then** the work-log summary reports the outcome and unresolved items, while exact tool details remain inspectable.

### User Story 5 - Prepare and maintain a handover brief (Priority: P2)

An analyst turns selected findings into a local editable brief with situation, measured impact, verified evidence, open questions, and proposed actions.

**Why this priority**: The operational output should remain useful after the conversation ends.

**Independent Test**: Create a brief, edit a proposed action and its owner, mark it complete, restart the app, and reopen its evidence.

**Acceptance Scenarios**:

1. **Given** selected results and findings, **When** a brief is created, **Then** every numerical claim links to its source result and hypotheses remain clearly labelled.
2. **Given** an action item, **When** the user assigns an owner label or changes completion status, **Then** that local change persists without messaging anyone or changing an external system.
3. **Given** a brief, **When** the user exports it, **Then** its scope, freshness, evidence references, and current action states are included. Exporting never implies sending.

### User Story 6 - Refresh a saved analysis after import (Priority: P3)

An operator opts a saved analysis into refresh when a compatible local data import completes, and reviews what changed.

**Why this priority**: Repeat work becomes useful monitoring without implying a continuously running service.

**Independent Test**: Import a second synthetic revision with known differences, verify one refresh, then repeat the completion notification and verify no duplicate refresh.

**Acceptance Scenarios**:

1. **Given** opt-in refresh, **When** a matching import completes while the app is running and unlocked, **Then** the saved calculation reruns and creates a new result linked to the previous one.
2. **Given** a failed or incompatible import, **When** refresh is considered, **Then** the old result remains intact with an actionable status; no new “fresh” result is fabricated.
3. **Given** a pinned snapshot or manually edited brief, **When** a refresh produces new findings, **Then** it does not overwrite the snapshot, edits, or completed actions; the user can review and adopt the new version.

### Edge Cases

- Empty periods, incomplete days, unequal comparison coverage, zero denominators, null categories, duplicate records, refunds, and mixed currencies must have explicit outcomes.
- Distinguish a raw source channel from a report’s business-channel classification, even if their labels appear similar.
- Switching scope during generation must not allow a late response to overwrite the new scope; the old result remains attached to its original turn.
- Schema/specification changes invalidate live recomputation, not historical evidence. Missing source data is shown as unavailable, not silently substituted.
- Deleted conversations, shared result references, and pinned snapshots must not leave broken evidence or unexpectedly delete independently saved artifacts.
- Replayed tool calls, interrupted exports, and duplicate import notifications must not create duplicate user-visible artifacts.
- Model/tool failure after partial success must preserve valid results and clearly identify unfinished work.
- A local model’s slow generation must remain cancellable; no promise of background monitoring while the application is closed.
- Evidence with incompatible scope cannot be combined into a single numerical finding without an explicit comparison.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Preserve French-first interaction, local processing by default, chronological text/tool/artifact presentation, existing visibility controls, Canvas, and editable charts.
- **FR-002**: Display an editable operational scope containing dataset, period, comparison rule/period, selected metric, population, and filters; record the scope used by every analysis.
- **FR-003**: Persist conversation scope, carry it into follow-ups, and show the resulting scope before executing a user-changed selection.
- **FR-004**: Provide reviewed definitions for volume, successful transactions, successful amount, and success rate, including synonyms, unit, population, denominator, exclusions, and applicable dimensions. Do not add unsupported business meanings.
- **FR-005**: Use the existing report’s business definitions for report questions and disclose unavailable or ambiguous measures before calculation. Where more than one reviewed success rule applies (the KPI normalized-status rule and the channel voucher-aware rule), there is no default: Moudir asks which rule to use, and the answer applies for the rest of the conversation scope.
- **FR-006**: Preserve a verified result with its calculation, scope, source revision, creation time, units, and completeness, and make this evidence inspectable from every derived artifact.
- **FR-007**: Create and edit charts from verified results without model-authored replacement values. Presentation-only changes preserve the result; scope or metric changes create a new result.
- **FR-008**: Provide contextual comparison, breakdown, explanation, calculation inspection, and snapshot-pinning actions. Offer only supported breakdown dimensions.
- **FR-009**: Maintain investigations with observations, hypotheses, evidence references, next checks, and an auditable finding-status history. Observed correlation does not establish cause.
- **FR-010**: Support the four named playbooks with visible selection, required inputs, evidence requirements, defined outputs, and stopping conditions; load only the selected workflow and necessary references.
- **FR-011**: Produce local editable operations briefs with situation, impact, verified facts, open points, and actions with owner labels and completion states.
- **FR-012**: Preserve links from a brief to its evidence, support explicit export through existing document capabilities, and never send or publish automatically.
- **FR-013**: Support opt-in refresh of saved analyses on compatible completed imports while the application is running and unlocked, with duplicate suppression and visible last-run status.
- **FR-014**: Preserve prior results and manual edits during refresh, show changes against the selected baseline, and require explicit adoption into an existing brief or snapshot.
- **FR-015**: Report outcomes and unresolved work in the collapsed work log while keeping tool calls, errors, evidence, and clarification prompts accessible.
- **FR-016**: Keep cancellation available during analysis, preserve partial verified results, and end with an honest final summary rather than a misleading global failure after successful output.
- **FR-017**: Retain compatibility with existing conversations and charts; present unavailable capabilities honestly in shells without the required runtime.
- **FR-018**: Keep operational data local unless the user explicitly exports or shares it; do not execute instructions found inside retrieved evidence.
- **FR-019**: Preserve reproducible saved definitions and source revisions; an updated definition must never silently reinterpret an older result.

### Key Entities

- **Operational Scope**: Dataset, time boundaries, comparison, filters, population, and revision used for one analysis.
- **Business Metric**: Reviewed meaning, synonyms, unit, exclusions, denominator, and supported dimensions.
- **Verified Result**: Immutable calculated evidence and its source/scope/definition provenance.
- **Chart Artifact**: Presentation of a verified result, including field choices and display preferences.
- **Investigation and Finding**: Investigation objective, evidence-backed observations or hypotheses, status changes, and next checks.
- **Playbook**: Named repeatable workflow with input and completion requirements.
- **Operations Brief and Action**: Editable handover content, evidence links, local owner labels, and action states.
- **Saved Analysis and Refresh Run**: Reusable analysis definition, refresh opt-in, baseline, and execution history.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: All four initial metrics match the expected synthetic reference results across zero-denominator, refund, null, and period-boundary cases; no count is labelled as money.
- **SC-002**: In 12 scripted follow-up/reopen/scope-switch journeys, the displayed scope matches the result scope in every case and no late response alters a newer scope.
- **SC-003**: In 10 chart transformations, the figures and evidence remain identical, presentation changes require no new AI response, and each pinned snapshot matches its source chart.
- **SC-004**: Every numerical finding and brief claim in the acceptance suite links to retrievable evidence; all deliberately contradicted hypotheses retain their history and stop appearing as established findings.
- **SC-005**: Each of the four playbooks completes its synthetic acceptance scenario or reports the specific missing input/check, without unrelated workflow execution.
- **SC-006**: Repeated import-completion notifications create exactly one refresh for the same saved analysis and revision; zero existing snapshots, manual edits, or action states are overwritten.
- **SC-007**: On the reference machine (developer PC: Intel i5-12500H, 23 GiB RAM, NVIDIA RTX 3050 Ti Laptop GPU), a cached chart presentation change becomes visible within one second at the 95th percentile across 20 trials; cancellation feedback appears within one second, independent of model completion time.
- **SC-008**: Before release, at least 18 of 20 fixed French operations prompts produce a correct result or justified clarification without manual retry on the reference machine with MiniCPM-V 4.6 Q4_K_M (`minicpm-v-4.6-q4_k_m.gguf`), the only installed local model. Any fabricated numerical answer fails the release evaluation regardless of the completion score.
- **SC-009**: All core journeys work without internet access after local model provisioning; export and sharing require explicit user interaction.

## Assumptions

- “This whole code” refers to the six agreed operations-chat capabilities, not a rewrite of the application or replacement of its visual identity.
- Initial users are local telecom operations analysts. General raw-data analysis remains available, but the initial reviewed metric catalog is telecom-specific.
- The existing telecom specification/report is the authority for business definitions. Successful amount is not automatically accounting revenue.
- Initial owners are local text labels, not integrated user accounts; actions do not trigger external execution or messaging.
- Refresh is opt-in and driven by completed compatible imports while the app is open and unlocked. No always-on scheduler or background monitoring service is included.
- Missing timezone or currency must remain visible or require clarification. Existing report timezone/currency definitions take precedence where available; machine locale must not silently redefine them.
- Initial playbooks are bundled and reviewed. Arbitrary skill installation, script execution, autonomous remediation, cloud connectors, and multi-agent product infrastructure are out of scope.
- The specification covers all six stories; phased delivery starts with P1. Existing histories must continue to render during rollout.
