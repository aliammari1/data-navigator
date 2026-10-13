# BIRD-SQL Mini-Dev Feasibility Verdict: UNSUPPORTED (future work, no score claimed)

Inspected 2026-10-08: `evals/live-text-to-sql.eval.ts` (system prompt hardcodes the
single-table telecom `ANALYTICS_DDL`), Moudir plan/spec pipeline (telecom-schema-bound
`get_schema`, Zod plan schemas, DuckDB execution, `assertReadOnlySql`).

## Why the unmodified application cannot run BIRD Mini-Dev

1. Arbitrary external schemas: BIRD Mini-Dev = 500 SELECT-only pairs over 11 unrelated
   multi-table SQLite databases. Moudir has no external-schema mode; prompts carry only
   the active DailyTransactions schema.
2. Evidence fields: BIRD questions ship per-question evidence (domain value mappings).
   The pipeline has no evidence plumbing.
3. Dialect + execution: BIRD grades SQLite execution against the original DB files.
   Moudir generates DuckDB-dialect SQL executed on the app's in-memory DuckDB.
4. Gold separation: adapting the harness to inject BIRD schemas would change what is
   being measured (no longer the shipped pipeline) without production-architecture work.

## Decision

No BIRD download was performed, no subset was run, and NO BIRD score is claimed anywhere.
BIRD Mini-Dev (bird-bench/mini_dev, `birdsql/bird_mini_dev`, cc-by-sa-4.0) is recorded as
future external-generalization work: it would require an external-schema evaluation mode
plus SQLite-dialect execution, followed by a prespecified 30–50 SELECT-only subset with
official EX grading and dialect-difference accounting. The thesis states this in one
Perspectives paragraph only.
