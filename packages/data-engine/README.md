# Data engine

`@dn/data-engine` contains the portable data-engine contracts, read-only SQL guard,
DuckDB query builders, and summary-result helpers used by the application. It does not start DuckDB or own
connections, persistence, or file access; those stay in the consuming host.

The query builders quote identifiers and parameterize keyset cursor values. Their
optional `where` clauses are SQL expressions supplied by the caller, so callers
must validate or construct those expressions before passing them in.
