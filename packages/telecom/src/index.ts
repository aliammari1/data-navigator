/**
 * Curated root surface. Every domain module is also reachable as
 * `@dn/telecom/domain/<module>`, which forwarding shims in the app use.
 */
export * from "./domain/host-port";
export * from "./domain/session-store";
export * from "./domain/telecom-math";
export * from "./domain/telecom-spec-default";
export * from "./domain/telecom-spec-schema";
export * from "./domain/telecom-time-store";
export type * from "./domain/types";
