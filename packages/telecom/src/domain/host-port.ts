/**
 * Host port for the telecom SQL layer. The package builds SQL; the host owns
 * execution (native DuckDB bridge) and binds it once at composition time.
 */

type TelecomRow = Record<string, unknown>;

/** Executes a read-only SQL statement against the host query engine. */
export type TelecomReadOnlyQuery = (sql: string) => Promise<TelecomRow[]>;

let boundQuery: TelecomReadOnlyQuery | null = null;

/** Binds the host query engine. Rebinding replaces the previous binding. */
export function bindTelecomQueryHost(query: TelecomReadOnlyQuery): void {
  boundQuery = query;
}

/** Runs a read-only query through the bound host engine; throws when no host is bound. */
export async function runReadOnlyQuery(sql: string): Promise<TelecomRow[]> {
  if (!boundQuery) {
    throw new Error(
      "@dn/telecom: no query host bound. Call bindTelecomQueryHost() at composition time.",
    );
  }
  return boundQuery(sql);
}
