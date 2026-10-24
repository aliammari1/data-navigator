import type { ChannelGroup } from "@/features/telecom/lib/canal-groups";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";

type VoucherSubtypeSection = { title: string; channels: ChannelDef[] };

const VOUCHER_GROUP_COLORS: Record<string, string> = {
  "Evoucher On Demand": "#a6e3a1",
  "Legacy Voucher": "#f9e2af",
  "TBT Voucher": "#cba6f7",
};

function voucherSubtypeSections(
  lineType: "fixe" | "mobile",
  evoucherOnDemand?: ChannelDef[],
  legacyVoucher?: ChannelDef[],
  tbtVoucher?: ChannelDef[],
): VoucherSubtypeSection[] {
  const sections: VoucherSubtypeSection[] = [];
  const push = (title: string, channels?: ChannelDef[]) => {
    if (channels?.length) sections.push({ title, channels });
  };

  if (lineType === "fixe") {
    push("Evoucher On Demand", evoucherOnDemand);
    push("Legacy Voucher", legacyVoucher);
    push("TBT Voucher", tbtVoucher);
  } else {
    push("Legacy Voucher", legacyVoucher);
    push("TBT Voucher", tbtVoucher);
    push("Evoucher On Demand", evoucherOnDemand);
  }
  return sections;
}

export function voiceLineSummaryGroups(input: {
  ttcash: ChannelDef[];
  voucher: ChannelDef[];
  evoucherOnDemand?: ChannelDef[];
  legacyVoucher?: ChannelDef[];
  tbtVoucher?: ChannelDef[];
  lineType: "fixe" | "mobile";
}): ChannelGroup[] {
  const { legacyVoucher, tbtVoucher, evoucherOnDemand, lineType, ttcash, voucher } = input;
  if (legacyVoucher && tbtVoucher) {
    if (lineType === "fixe" && evoucherOnDemand) {
      return [
        { label: "TTCASH", channels: ttcash, color: "#89b4fa" },
        { label: "Evoucher On Demand", channels: evoucherOnDemand, color: "#a6e3a1" },
        { label: "Legacy Voucher", channels: legacyVoucher, color: "#f9e2af" },
        { label: "TBT Voucher", channels: tbtVoucher, color: "#cba6f7" },
      ];
    }
    if (lineType === "mobile" && evoucherOnDemand) {
      return [
        { label: "TTCASH", channels: ttcash, color: "#89b4fa" },
        { label: "Legacy Voucher", channels: legacyVoucher, color: "#f9e2af" },
        { label: "TBT Voucher", channels: tbtVoucher, color: "#cba6f7" },
        { label: "Evoucher On Demand", channels: evoucherOnDemand, color: "#a6e3a1" },
      ];
    }
    return [
      { label: "TTCASH", channels: ttcash, color: "#89b4fa" },
      { label: "Legacy Voucher", channels: legacyVoucher, color: "#f9e2af" },
      { label: "TBT Voucher", channels: tbtVoucher, color: "#cba6f7" },
    ];
  }
  return [
    { label: "TTCASH", channels: ttcash, color: "#89b4fa" },
    { label: "Voucher", channels: voucher, color: "#cba6f7" },
  ];
}

export function activeVoucherChannelsForSubtype(
  subtype: string,
  voucher: ChannelDef[],
  evoucherOnDemand?: ChannelDef[],
  legacyVoucher?: ChannelDef[],
  tbtVoucher?: ChannelDef[],
): ChannelDef[] {
  switch (subtype) {
    case "evoucher":
      return evoucherOnDemand ?? voucher;
    case "legacy":
      return legacyVoucher ?? voucher;
    case "tbt":
      return tbtVoucher ?? voucher;
    default:
      return voucher;
  }
}

export function voucherSubtypeTableTitle(subtype: string): string {
  switch (subtype) {
    case "evoucher":
      return "Evoucher On Demand (Longueur code: 12, série: 15)";
    case "legacy":
      return "Legacy Voucher (Longueur code: 14, série: 11)";
    case "tbt":
      return "TBT Voucher (Longueur code: 13/15, série: 8-12/13)";
    default:
      return "Vouchers — Vue consolidée (Tous types)";
  }
}

export function voiceLineSubtypeBlocks(input: {
  lineType: "fixe" | "mobile";
  evoucherOnDemand?: ChannelDef[];
  legacyVoucher?: ChannelDef[];
  tbtVoucher?: ChannelDef[];
}): VoucherSubtypeSection[] {
  return voucherSubtypeSections(
    input.lineType,
    input.evoucherOnDemand,
    input.legacyVoucher,
    input.tbtVoucher,
  );
}
