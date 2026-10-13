# Evaluation Comparison — Completed, Blocked, Skipped (2026-10-08)

Existing project-specific results are unchanged: 12/12 deterministic SQL regression,
15/15 multilingual routing, 20/30 composite Moudir tasks, 0/20 unrestricted generative
Text-to-SQL (re-confirmed: deterministic suite re-ran 12/12 today).

| Benchmark | Status | Dataset/cases | Actual result | Evidence location | Limitation |
|---|---|---|---|---|---|
| TPC-H-derived workload (DuckDB tpch ext.) | COMPLETED | All 22 queries, SF0.1 (600K lineitems) + SF1 (6.0M), baseline + 4-CPU constrained | 88/88 value-match vs `tpch_answers()`; slowest SF1 Q9 105 ms (base) | `reports/external-eval/tpch-derived-sf*.json`, `docs/external-benchmarks/02-tpch-summary.md` | Fixed bind params; generated data differs slightly from official spec; native-engine latency, not end-to-end UI; NOT an official TPC-H result |
| Synthetic telecom KPI cross-check | COMPLETED | 12 invented rows, real spec status codes | 39/39 checks: status categories, rates, revenue, hourly/daily buckets match Python-stdlib-verified expectations | `reports/external-eval/telecom-kpi-crosscheck.json`, `evals/telecom-kpi-crosscheck.eval.ts` | Spot-check scale; canal mapping covered by existing 12/12 suite, not here |
| OWASP ASVS 5.0 (scoped subset) | COMPLETED | 13 applicable requirements, v5.0.0 IDs | 8 PASS, 3 FAIL (pairing entropy 19.78<20 bits; codes reusable in TTL; no CSV formula-escaping), 2 N/A + NOT TESTED | `docs/external-benchmarks/03-asvs-matrix.md`; tests: 151/151 pass | Selected subset only — no compliance claim |
| WCAG 2.2 (scoped) | COMPLETED (automated) / NOT TESTED (manual) | axe on 2 component scopes + static markup review | Automated: no violations (11 tests). Static: `lang="fr"` default PARTIAL, Arabic `lang`/`dir` GAP | `docs/external-benchmarks/04-wcag-evaluation.md`, `tests/a11y/dialog-form.a11y.test.tsx` | No browsers in env → keyboard walkthrough, contrast, target size, RTL rendering NOT TESTED; no AA claim |
| BIRD-SQL Mini-Dev | SKIPPED (future work) | — | No score claimed | `docs/external-benchmarks/05-bird-feasibility.md` | Unmodified app has no external-schema/evidence/SQLite-dialect mode |
| PaySim | REMOVED from scope | — | Not downloaded, not evaluated | `docs/external-benchmarks/01-research-decisions.md` | Mobile-money fraud schema not representative of telecom reporting |

## Reproduction

```bash
# TPC-H-derived (needs: node, @duckdb/node-api installed, tpch extension — all present)
node scripts/external-eval/tpch-derived.mjs --sf 0.1 --tag baseline
taskset -c 0-3 node scripts/external-eval/tpch-derived.mjs --sf 0.1 --tag constrained
node scripts/external-eval/tpch-derived.mjs --sf 1 --tag baseline
taskset -c 0-3 node scripts/external-eval/tpch-derived.mjs --sf 1 --tag constrained
# Telecom cross-check + full deterministic suite
pnpm test:eval
# Security evidence
pnpm vitest run tests/security tests/electron/collab-pairing.test.ts tests/platform/lan/pairing.test.ts
# Accessibility evidence
pnpm vitest run tests/a11y/dialog-form.a11y.test.tsx tests/features/data-import/helpers.test.tsx
```

Environment recorded per artifact (timestamp, git rev, OS/CPU/RAM, Node 24, DuckDB
node-api 1.5.4-r.1, CPU affinity). No datasets, weights, or credentials committed:
all fixtures are invented rows in-repo; model weights stayed in user config dir.
