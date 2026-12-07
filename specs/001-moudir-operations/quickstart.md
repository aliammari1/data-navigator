# Quickstart: Validating Moudir Operations Chat

Date: 2026-12-04. Run all commands from the repository root. Fixtures must be synthetic and deterministic (see `scripts/generate-telecom-*.mjs`). Never use a real extract.

## 0. Baseline (before Slice 1)

```bash
pnpm --filter @dn/data-navigator exec vitest run tests/features/data-formulator
cargo test --manifest-path apps/data-navigator/src-tauri/Cargo.toml
pnpm run typecheck:app
```

Record the failures that already exist. Earlier work found typecheck failures in `canvas-file-tree.tsx`, `desktop-store.ts`, `controls.tsx` and `spec-unit-amount-table.tsx`. Each slice must add no new failures, and these existing failures must not be reported as fixed.

## 1. Synthetic fixture

Add one deterministic generator that writes a small two-day dataset in which:

- the ranking by volume and the ranking by successful amount differ by business channel;
- raw `CHANNEL` labels differ from the business-channel classification;
- the data includes a refund, a null category, a zero-denominator segment, an incomplete second day, and a voucher payment;
- a second revision has known per-channel differences, for refresh testing.

The expected values live next to the generator as a hand-checked JSON reference. Both the TS and Rust tests read it.

## 2. Per-slice gates

| Slice | Targeted proof |
| --- | --- |
| 1 Provenance and metrics | `vitest run tests/features/telecom tests/features/data-formulator/moudir-context.test.ts` and `cargo test operations`. First write a failing test that reproduces the period-relabelling bug. Cover metric parity against the reference for both voucher variants, zero denominators, mixed currencies, `stale-generation`, reading a legacy snapshot, and migrating a copied synthetic `chat.db` from `user_version` 0 to the new version. |
| 2 Result-linked charts | Vitest for the chart artifact and store. Check figure parity across table, chart and narrative. Spy on the query and turn clients to confirm a presentation edit calls neither. Cover pin/unpin/undo, rendering a legacy `ChartPart`, and the `needs-new-result` path. |
| 3 Visible scope | 12 scripted journeys in a store test (follow-up, “et pour hier ?”, reopen, dataset switch elsewhere, cancellation, a late response after a scope edit), plus an a11y test of the scope chips (keyboard, labels, 320 px wrapping). |
| 4 Investigations and playbooks | Rust tests for finding transitions, rejection of cross-scope evidence, playbook tool restriction, and a single system message at index 0. Vitest for the investigation card and the collapsed work-log outcome. |
| 5 Briefs | Rust tests for revision conflicts, action edits surviving a proposal, and evidence that survives conversation deletion. Vitest for the export payload (scope, freshness, evidence ids, action states). |
| 6 Refresh | Rust tests for duplicate `refresh_on_import_committed`, restart with a pending run, lock and unlock, schema mismatch → `incompatible`, a spec change, overlapping runs, and `refresh_adopt` creating new revisions only. |

When `packages/*` contracts change, also run `pnpm run typecheck:packages`, `pnpm run check:architecture` and `pnpm run check:deps`.

## 3. Acceptance journeys (desktop app)

Start the app with `pnpm --filter @dn/data-navigator dev`, then load the synthetic dataset.

1. **US1**: Ask « Top canaux par volume et par montant réussi hier ». You should get two results and two charts whose rankings differ. « Voir le calcul » shows the definition and the period. Switching between bar and donut is instant and fires no model turn. Pin the chart: the pinned figures and scope are identical.
2. **US1 revenue**: Ask « Quel est le revenu ? ». Moudir asks for clarification or offers « montant réussi ». It must never relabel that amount as revenue.
3. **US2**: Set the scope chips, ask « et pour hier ? », then reopen the conversation after activating another dataset on the report screen. The scope is restored or marked unavailable.
4. **US3**: Ask « Pourquoi le taux de réussite baisse ? ». The card shows the measured change first. Inject contradicting evidence: the finding becomes « Contredit » and its history stays visible.
5. **US4**: Run `/bilan`, `/ecarts` and `/qualite` (with a check deliberately left unavailable), then `/passation`. Each produces its sections or names the missing input.
6. **US5**: Create a brief, edit an action owner, mark it « fait », restart the app, open its evidence, and export it.
7. **US6**: Turn on refresh, import revision 2 bound to the same source family, and trigger the completion twice. Exactly one run occurs, the diff is shown, and the pin and brief stay unchanged until you adopt the update.

For automation, extend `tests/e2e/complete-user-journeys.spec.ts` (`pnpm --filter @dn/data-navigator run test:e2e`) for the renderer journeys. Model-dependent steps stay in the live evaluation.

## 4. Local-model release evaluation (SC-007, SC-008)

```bash
pnpm --filter @dn/data-navigator run test:eval:live
```

Add 20 fixed French operations prompts to `apps/data-navigator/evals/` (for example `operations-chat.eval.ts`, with synthetic cases in `evals/fixtures/`). Pass requires at least 18 of 20 answers that are correct or justified clarifications. Any fabricated number fails the evaluation. Reference: this developer PC (Intel i5-12500H, 23 GiB RAM, NVIDIA RTX 3050 Ti Laptop GPU) with `minicpm-v-4.6-q4_k_m.gguf` (MiniCPM-V 4.6, Q4_K_M), the only installed model. Record the context size, inference parameters and fixture revision with each run. Include prompts where both success rules apply; the correct outcome is a variant clarification, not a number. Measure chart presentation latency at p95 over 20 trials, and cancellation feedback, on the same machine.

## 5. Offline check (SC-009)

Disconnect the network after the model has been provisioned, then repeat journeys 1 to 6. Export must run only after an explicit user action.
