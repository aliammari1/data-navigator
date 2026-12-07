import { NON_REVENUE_CHANNELS } from "./report-engine";
import type { TelecomChannelSpec, TelecomSpec } from "./telecom-spec-schema";

/** One list of channels in the spec, numbered like the V4.4 document. */
export interface SpecChannelSection {
  id: string;
  /** Section number in the specification document, e.g. "6.1.2.1". */
  number: string;
  /** Chapter heading shared by sibling sections, e.g. "Recharge Voix". */
  chapter: string;
  title: string;
  /** Single-channel sections can be edited but never emptied or extended. */
  single: boolean;
  /** Whether the Type Recharge (Revenu / Non Revenu) flag applies to this section. */
  revenue: boolean;
  read: (spec: TelecomSpec) => TelecomChannelSpec[];
  write: (spec: TelecomSpec, channels: TelecomChannelSpec[]) => void;
}

function list(
  id: string,
  number: string,
  chapter: string,
  title: string,
  revenue: boolean,
  read: (spec: TelecomSpec) => TelecomChannelSpec[],
  write: (spec: TelecomSpec, channels: TelecomChannelSpec[]) => void,
): SpecChannelSection {
  return { id, number, chapter, title, single: false, revenue, read, write };
}

function single(
  id: string,
  number: string,
  chapter: string,
  title: string,
  read: (spec: TelecomSpec) => TelecomChannelSpec,
  write: (spec: TelecomSpec, channel: TelecomChannelSpec) => void,
): SpecChannelSection {
  return {
    id,
    number,
    chapter,
    title,
    single: true,
    revenue: false,
    read: (spec) => [read(spec)],
    write: (spec, channels) => {
      const [channel] = channels;
      if (channel) {
        write(spec, channel);
      }
    },
  };
}

/** Every channel list of the spec, in document order. */
export const SPEC_CHANNEL_SECTIONS: readonly SpecChannelSection[] = [
  list(
    "billPayment",
    "2",
    "Bill Payment",
    "Canaux de paiement des factures",
    true,
    (s) => s.categories.billPayment.channels,
    (s, c) => {
      s.categories.billPayment.channels = c;
    },
  ),
  list(
    "creditTransfer",
    "3",
    "Credit Transfer",
    "Services de transfert de crédit",
    true,
    (s) => s.categories.creditTransfer.services,
    (s, c) => {
      s.categories.creditTransfer.services = c;
    },
  ),
  single(
    "vfpGeneration",
    "4.1",
    "Voucher For Payment",
    "Génération",
    (s) => s.categories.voucherForPayment.generation,
    (s, c) => {
      s.categories.voucherForPayment.generation = c;
    },
  ),
  list(
    "vfpRedemption",
    "4.2",
    "Voucher For Payment",
    "Redemption",
    true,
    (s) => s.categories.voucherForPayment.redemption,
    (s, c) => {
      s.categories.voucherForPayment.redemption = c;
    },
  ),
  list(
    "eodVoix",
    "5.1.a",
    "Voucher For Recharge Management",
    "Evoucher on Demand — Voix",
    false,
    (s) => s.categories.voucherForRechargeManagement.evoucherOnDemand.voix,
    (s, c) => {
      s.categories.voucherForRechargeManagement.evoucherOnDemand.voix = c;
    },
  ),
  list(
    "eodData",
    "5.1.b",
    "Voucher For Recharge Management",
    "Evoucher on Demand — DATA",
    false,
    (s) => s.categories.voucherForRechargeManagement.evoucherOnDemand.data,
    (s, c) => {
      s.categories.voucherForRechargeManagement.evoucherOnDemand.data = c;
    },
  ),
  single(
    "tbtGeneration",
    "5.2.1",
    "Voucher For Recharge Management",
    "Carte convergente (TBT) — Génération",
    (s) => s.categories.voucherForRechargeManagement.tbtConvergent.generation,
    (s, c) => {
      s.categories.voucherForRechargeManagement.tbtConvergent.generation = c;
    },
  ),
  single(
    "tbtActivation",
    "5.2.2",
    "Voucher For Recharge Management",
    "Carte convergente (TBT) — Activation",
    (s) => s.categories.voucherForRechargeManagement.tbtConvergent.activation,
    (s, c) => {
      s.categories.voucherForRechargeManagement.tbtConvergent.activation = c;
    },
  ),
  single(
    "tbtRefund",
    "5.2.3",
    "Voucher For Recharge Management",
    "Carte convergente (TBT) — Annulation de l'activation",
    (s) => s.categories.voucherForRechargeManagement.tbtConvergent.refund,
    (s, c) => {
      s.categories.voucherForRechargeManagement.tbtConvergent.refund = c;
    },
  ),
  list(
    "fixedTtcash",
    "6.1.1.1",
    "Recharge Voix",
    "Lignes fixes — Par TTCASH",
    true,
    (s) => s.categories.recharge.voix.fixed.ttcash,
    (s, c) => {
      s.categories.recharge.voix.fixed.ttcash = c;
    },
  ),
  list(
    "fixedVoucher",
    "6.1.1.2",
    "Recharge Voix",
    "Lignes fixes — Par Voucher",
    true,
    (s) => s.categories.recharge.voix.fixed.voucher,
    (s, c) => {
      s.categories.recharge.voix.fixed.voucher = c;
    },
  ),
  list(
    "mobileTtcash",
    "6.1.2.1",
    "Recharge Voix",
    "Lignes mobiles — Par TTCASH",
    true,
    (s) => s.categories.recharge.voix.mobile.ttcash,
    (s, c) => {
      s.categories.recharge.voix.mobile.ttcash = c;
    },
  ),
  list(
    "mobileVoucher",
    "6.1.2.2",
    "Recharge Voix",
    "Lignes mobiles — Par Voucher",
    true,
    (s) => s.categories.recharge.voix.mobile.voucher,
    (s, c) => {
      s.categories.recharge.voix.mobile.voucher = c;
    },
  ),
  list(
    "internetSabba",
    "6.2.1",
    "Recharge DATA",
    "Internet Sabba (électronique)",
    true,
    (s) => s.categories.recharge.data.internetSabba,
    (s, c) => {
      s.categories.recharge.data.internetSabba = c;
    },
  ),
  list(
    "evoucherData",
    "6.2.2",
    "Recharge DATA",
    "Evoucher DATA",
    true,
    (s) => s.categories.recharge.data.evoucherData,
    (s, c) => {
      s.categories.recharge.data.evoucherData = c;
    },
  ),
];

/** Returns a copy of the spec with one section's channels replaced. */
export function withSectionChannels(
  spec: TelecomSpec,
  sectionId: string,
  channels: TelecomChannelSpec[],
): TelecomSpec {
  const next = structuredClone(spec);
  SPEC_CHANNEL_SECTIONS.find((section) => section.id === sectionId)?.write(next, channels);
  return next;
}

/** Whether a channel counts in the revenue KPI (explicit flag, else the spec's name list). */
export function isChannelRevenue(channel: TelecomChannelSpec): boolean {
  return channel.revenue ?? !NON_REVENUE_CHANNELS.has(channel.name);
}

/** Human-readable identification criteria, as the specification document words them. */
export function describeChannelCriteria(channel: TelecomChannelSpec): string {
  const parts = [
    `${channel.brandD.length > 1 ? "Marques" : "Marque"} ${channel.brandD.join(", ")}`,
  ];
  if (channel.accountLayerId !== undefined) {
    parts.push(`Couche ${channel.accountLayerId}`);
  }
  if (channel.accountGroupId !== undefined) {
    parts.push(`Groupe ${channel.accountGroupId}`);
  }
  if (channel.accountMsisdn !== undefined) {
    parts.push(`MSISDN ${channel.accountMsisdn}`);
  }
  return parts.join(" · ");
}
