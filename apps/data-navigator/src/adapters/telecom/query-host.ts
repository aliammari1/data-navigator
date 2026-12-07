import { bindTelecomQueryHost } from "@dn/telecom/domain/host-port";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";

/**
 * Binds the native DuckDB read-only query bridge to the telecom SQL layer.
 * Idempotent: rebinding installs the same forwarding function.
 */
bindTelecomQueryHost((sql) => runReadOnlyQuery(sql));
