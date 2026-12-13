# SQL reference
run_sql accepts one read-only SELECT from one registered view, without joins, CTEs, or subqueries. Use exact quoted identifiers returned by get_schema.
Synthetic example, only if these columns are present:
SELECT "channel", COUNT(*) AS volume, SUM("amount") AS amount FROM "example_view" GROUP BY "channel" ORDER BY volume DESC LIMIT 5
Determine whether COUNT(*) or a quantity sum defines volume. Determine which statuses, refunds, currency, and period define the amount before calling it revenue. For two rankings, run separate ORDER BY queries. Let DuckDB perform arithmetic and sorting.
Supported functions include count, sum, avg, min, max, median, round, abs, lower, upper, trim, coalesce, nullif, cast, try_cast, date_trunc, extract. Results contain at most 50 rows; request small aggregates rather than raw extracts.
