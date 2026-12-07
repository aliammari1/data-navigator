# @dn/telecom

Portable telecom domain: models, formulas, canal/revenue/status/period/anomaly/KPI logic, the generated default spec, SQL builders, report view models and session/time state.

Host dependencies are injected: `bindTelecomQueryHost(runReadOnlyQuery)` supplies native query execution, and `createTelecomStore(storage)` takes the durable `StateStorage`, so the app owns the single session-store instance. Persisted keys (`telecom-session-v1`, `telecom-session-context-v1`) are unchanged. `DEFAULT_TELECOM_SPEC` is generated from `apps/data-navigator/telecom-spec.config.yaml` by `pnpm --filter @dn/data-navigator run telecom:spec:sync`.
