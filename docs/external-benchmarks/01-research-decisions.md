# External Benchmark Research & Feasibility Decisions

Date: 2026-10-08. Sources: official docs retrieved 2026-10-08 (see URLs).
Existing project-specific results (12/12, 15/15, 20/30, 0/20) are preserved and NOT reinterpreted.

> REVISION 2026-10-08: PaySim removed from scope — its mobile-money fraud schema is not
> representative of the telecom reporting domain. No PaySim data was downloaded (the
> earlier download attempt was aborted before completion) and no PaySim results will appear
> in the thesis. Focus: TPC-H-derived workloads, synthetic telecom fixtures, ASVS, WCAG,
> BIRD as future work.

## A. PaySim mobile-money dataset — READY (via HuggingFace mirror)

- Authoritative origin: Lopez-Rojas, Elmir, Axelsson, "PaySim: A financial mobile money
  simulator for fraud detection", EMSS 2016, Larnaca. Simulator: GPL-3.0,
  https://github.com/EdgarLopezPhD/PaySim
- Kaggle copy (ealaxi/paysim1, "Synthetic Financial Datasets For Fraud Detection") needs
  Kaggle auth and is a 1/4 scale-down of the simulator output (~6.36M rows, 11 columns).
- Accessible mirror, same content: `purulalwani/Synthetic-Financial-Datasets-For-Fraud-Detection`
  (public, ungated, `financial_txns.parquet`, 273,667,706 bytes, 6,362,620 rows).
- Real schema: step (1 step = 1 hour, 744 steps = 30 days), type
  (CASH-IN, CASH-OUT, DEBIT, PAYMENT, TRANSFER), amount, nameOrig, oldbalanceOrg,
  newbalanceOrig, nameDest, oldbalanceDest, newbalanceDest, isFraud, isFlaggedFraud.
  No merchant (M*) balance data. Fraud only occurs in TRANSFER/CASH-OUT.
- Relevance: real public transactional workload for ingestion (CSV convert, Parquet cache,
  compression), profiling, counts/monetary aggregates, group-by type/step. It does NOT share
  DailyTransactions columns: no TRANSACTION_STATUS, brand, region, operator. `isFraud` is a
  simulator fraud label, NOT a transaction status — never equated.
- Resource: one 273 MB download to /tmp (never committed); DuckDB does the rest.
- Thesis wording: "external transactional workload (PaySim-derived synthetic mobile-money
  data)". Never "Tunisie Telecom data".

## B. TPC-H-derived DuckDB workload — READY

- Official DuckDB extension docs: https://duckdb.org/docs/current/core_extensions/tpch
  (`INSTALL tpch; LOAD tpch; CALL dbgen(sf=…); PRAGMA tpch(n); FROM tpch_queries();
  FROM tpch_answers();`). Extension v1.5.4 already installed locally — fully offline.
- `tpch_answers()` gives reference answers for all 22 queries at SF 0.01/0.1/1, enabling an
  independent correctness check per query.
- Caveats (documented): fixed bind parameters per query; generated DBs differ slightly from
  the official spec; this is NOT an audited TPC-H result.
- Existing repo bench covers only 5 queries (Q1,Q3,Q5,Q6,Q10) at SF 0.01/0.1 as vitest-bench
  (no machine-readable artifact). New work: all 22 queries, SF 0.1 + SF 1, unconstrained and
  `taskset` 4-CPU constrained, JSON results + correctness vs `tpch_answers()`.
- Thesis wording (mandatory): "Analytical workload derived from TPC-H". Never official
  TPC-H scores; no leaderboard comparison. TPC fair-use: descriptive/nominative use only.

## C. BIRD-SQL Mini-Dev — FEASIBILITY CHECK REQUIRED (likely FUTURE WORK)

- Canonical: https://github.com/bird-bench/mini_dev + `birdsql/bird_mini_dev` on HuggingFace.
  V1: 500 SELECT-only pairs over 11 SQLite DBs (+ MySQL/PG variants added 2025-07-04);
  V2 adds 270 SELECT+CRUD instances. License cc-by-sa-4.0. Metric: execution accuracy (EX).
  Known limitation: published analyses report substantial gold-SQL annotation noise, so any
  subset score needs failure review, not blind trust.
- Architectural fit (from code inspection): Moudir's generative path builds prompts around
  the active single-table telecom dataset schema (`get_schema`), telecom plan/spec Zod
  schemas, and DuckDB execution guarded by `assertReadOnlySql`. It has no external-schema
  mode, no per-question evidence-field plumbing, and no SQLite-dialect path. Supporting
  arbitrary BIRD schemas would require production-architecture changes.
- Decision rule: code-inspection first; a harness-only probe (no production changes) on a
  small prespecified subset is acceptable ONLY if the unmodified pipeline can actually
  consume an external schema. Otherwise mark UNSUPPORTED → future-work paragraph, no score.
  Local GGUF weights ARE present, so model availability is not the blocker.

## D. OWASP ASVS 5.0 — READY (scoped matrix)

- Source: https://github.com/OWASP/ASVS, latest stable 5.0.0. Requirement IDs versioned as
  v5.0.0-X.Y.Z (chapters: V1 Encoding/Sanitization incl. 1.2.4 parameterized queries;
  V2 Validation/Business Logic; V6 Authentication; plus session/access-control chapters).
- Applicable slice: 1.2.4 (SQL injection via read-only guard + parameterization), 2.2.x input
  validation at trusted IPC layer, pairing-code authN (V6-style lookup-secret properties),
  server-enforced LAN role demotion (access control), path allowlist (file validation),
  loopback-bind + Host allowlist (local HTTP boundary). Existing tests in tests/security/
  supply most evidence; no full-compliance claim.

## E. WCAG 2.2 — READY (scoped, automated + marked manual)

- Source: https://www.w3.org/TR/WCAG22/ (Recommendation). Applicable: 1.4.3 Contrast
  (Minimum), 2.1.1 Keyboard, 2.4.7 Focus Visible, 2.4.11 Focus Not Obscured (AA, new),
  2.5.8 Target Size Minimum 24px (AA, new), 3.1.1/3.1.2 Language of Page/Parts (EN/FR/AR,
  RTL), 3.3.1 Error Identification, 3.2.1 On Focus.
- Repo has vitest-axe (jsdom, runnable) + @axe-core/playwright (needs browsers; only
  ffmpeg cached → browser runs likely impossible). Plan: run existing vitest-axe specs,
  add one small scoped spec, mark interactive/manual checks NOT TESTED. No AA claim.
