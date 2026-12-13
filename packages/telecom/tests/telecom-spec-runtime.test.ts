import { afterEach, describe, expect, it } from "vitest";
import { CANAL_HIERARCHY } from "../src/domain/canal-hierarchy";
import { BILL_PAYMENT_CHANNELS } from "../src/domain/report-engine";
import { DEFAULT_MAPPING } from "../src/domain/session-store";
import { canalCaseExpr } from "../src/domain/sql";
import { SPEC_STATUS_CODES, SPEC_SUCCESS_FILTER } from "../src/domain/status-definitions";
import { DEFAULT_TELECOM_SPEC } from "../src/domain/telecom-spec-default";
import { applyTelecomSpec } from "../src/domain/telecom-spec-runtime";
import type { TelecomSpec } from "../src/domain/telecom-spec-schema";

function withEdits(): TelecomSpec {
  const spec = structuredClone(DEFAULT_TELECOM_SPEC);
  spec.dailyReport.statuses.success = [...spec.dailyReport.statuses.success, "OKX"];
  spec.categories.billPayment.channels = [
    { name: "NEWPAY", brandD: [39], accountMsisdn: "21600000001" },
  ];
  return spec;
}

describe("applyTelecomSpec", () => {
  afterEach(() => {
    applyTelecomSpec(DEFAULT_TELECOM_SPEC);
  });

  it("makes statuses, channels, classification and the canal tree follow the spec", () => {
    applyTelecomSpec(withEdits());

    const bill = CANAL_HIERARCHY.find((node) => node.id === "bill");
    expect({
      successHasNewCode: SPEC_STATUS_CODES.success.includes("OKX"),
      filterHasNewCode: SPEC_SUCCESS_FILTER.includes("'OKX'"),
      billChannels: BILL_PAYMENT_CHANNELS.map((channel) => channel.name),
      caseUsesNewMsisdn: canalCaseExpr(DEFAULT_MAPPING).includes("21600000001"),
      billTree: bill?.children?.map((child) => child.label),
    }).toEqual({
      successHasNewCode: true,
      filterHasNewCode: true,
      billChannels: ["NEWPAY"],
      caseUsesNewMsisdn: true,
      billTree: ["NEWPAY"],
    });
  });
});
