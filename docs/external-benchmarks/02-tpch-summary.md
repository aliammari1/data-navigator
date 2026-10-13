# TPC-H-Derived Workload — Measured Summary (2026-10-08)

Workload derived from TPC-H via DuckDB official tpch extension (dbgen + PRAGMA tpch(n)). NOT an official audited TPC-H result; fixed bind parameters; no leaderboard comparison.

| Query | SF0.1 base (ms) | SF0.1 4-CPU (ms) | SF1 base (ms) | SF1 4-CPU (ms) | Reference match |
|---|---|---|---|---|---|
| Q1 | 9.0 | 11.4 | 39.8 | 86.3 | 22/22 ✓ |
| Q2 | 6.0 | 7.2 | 14.2 | 13.1 | 22/22 ✓ |
| Q3 | 9.1 | 9.8 | 28.5 | 38.4 | 22/22 ✓ |
| Q4 | 8.3 | 10.2 | 29.8 | 41.5 | 22/22 ✓ |
| Q5 | 7.1 | 11.5 | 25.6 | 36.6 | 22/22 ✓ |
| Q6 | 2.1 | 2.0 | 7.3 | 13.0 | 22/22 ✓ |
| Q7 | 8.9 | 8.9 | 27.6 | 41.6 | 22/22 ✓ |
| Q8 | 6.9 | 8.9 | 22.9 | 27.8 | 22/22 ✓ |
| Q9 | 17.0 | 18.3 | 105.2 | 136.8 | 22/22 ✓ |
| Q10 | 31.1 | 33.8 | 60.2 | 84.6 | 22/22 ✓ |
| Q11 | 4.2 | 5.0 | 7.6 | 8.5 | 22/22 ✓ |
| Q12 | 8.2 | 9.4 | 23.7 | 50.3 | 22/22 ✓ |
| Q13 | 16.5 | 17.6 | 67.7 | 109.6 | 22/22 ✓ |
| Q14 | 3.6 | 3.5 | 18.7 | 23.9 | 22/22 ✓ |
| Q15 | 3.3 | 3.3 | 13.7 | 21.8 | 22/22 ✓ |
| Q16 | 8.0 | 8.7 | 35.6 | 42.3 | 22/22 ✓ |
| Q17 | 6.4 | 7.9 | 16.3 | 27.4 | 22/22 ✓ |
| Q18 | 13.1 | 17.9 | 80.2 | 181.0 | 22/22 ✓ |
| Q19 | 10.2 | 12.2 | 51.6 | 111.4 | 22/22 ✓ |
| Q20 | 7.6 | 7.6 | 21.3 | 40.1 | 22/22 ✓ |
| Q21 | 19.2 | 27.3 | 83.0 | 200.0 | 22/22 ✓ |
| Q22 | 5.7 | 8.0 | 23.3 | 44.6 | 22/22 ✓ |

- SF0.1: 600,121 lineitem rows (SF1: 6,001,215). dbgen ms: SF0.1 base run recorded in JSON; SF1 base 4619 / constrained 4938.
- Correctness: 88/88 value-matches vs bundled tpch_answers() (numeric-aware comparison; header-alias differences reported separately, not counted as failures).
- Slowest: SF1 Q9 (105.2 ms) on the unconstrained profile; SF1 Q21 (200.0 ms) on the four-CPU profile — all far below the 2,000 ms interaction target.
- CPU affinity recorded per run: baseline 0-15, constrained 0-3 (taskset). No memory ceiling enforced.
- Raw: reports/external-eval/tpch-derived-sf*.json. Runner: scripts/external-eval/tpch-derived.mjs (warmup 1 + 5 reps, median).
