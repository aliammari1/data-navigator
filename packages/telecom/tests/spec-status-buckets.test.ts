import { describe, expect, test } from "vitest";
import { addStatusMappingsToSpec, moveStatusCode } from "../src/domain/spec-status-buckets";
import { buildStatusMapping } from "../src/domain/status-mapping";
import { DEFAULT_TELECOM_SPEC } from "../src/domain/telecom-spec-default";
import type { TelecomSpec } from "../src/domain/telecom-spec-schema";

function withStatuses(statuses: Partial<TelecomSpec["dailyReport"]["statuses"]>): TelecomSpec {
  const spec = structuredClone(DEFAULT_TELECOM_SPEC);
  Object.assign(spec.dailyReport.statuses, statuses);
  return spec;
}

describe("moveStatusCode", () => {
  test("moves a code between spec lists, adds new codes, and removes codes from the spec", () => {
    const spec = withStatuses({ success: ["PST", "PST1"], declined: ["DCL"], refund: ["RFD"] });

    const moved = moveStatusCode(spec, "PST1", "declined").spec?.dailyReport.statuses;
    const added = moveStatusCode(spec, "NEW", "refund").spec?.dailyReport.statuses;
    const removed = moveStatusCode(spec, "PST1", null).spec?.dailyReport.statuses;

    expect({
      moved: [moved?.success, moved?.declined],
      added: added?.refund,
      removed: removed?.success,
      untouched: spec.dailyReport.statuses.success,
    }).toEqual({
      moved: [["PST"], ["DCL", "PST1"]],
      added: ["RFD", "NEW"],
      removed: ["PST"],
      untouched: ["PST", "PST1"],
    });
  });

  test("refuses to empty a spec list", () => {
    const spec = withStatuses({ refund: ["RFD"] });

    expect(moveStatusCode(spec, "RFD", "success")).toEqual({
      spec: null,
      error: "La liste REFUND doit garder au moins un code.",
    });
  });
});

describe("addStatusMappingsToSpec", () => {
  test("files confirmed categories into spec lists and returns codes with no spec list", () => {
    const spec = withStatuses({ success: ["PST"], hold: ["HLD"] });
    const other = buildStatusMapping("ODD", "ODD", "other");

    const { spec: next, outside } = addStatusMappingsToSpec(spec, [
      buildStatusMapping("OK2", "OK2", "success"),
      buildStatusMapping("WAIT", "WAIT", "instance"),
      other,
    ]);

    expect({
      success: next.dailyReport.statuses.success,
      hold: next.dailyReport.statuses.hold,
      outside,
    }).toEqual({ success: ["PST", "OK2"], hold: ["HLD", "WAIT"], outside: [other] });
  });
});
