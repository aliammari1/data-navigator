import { VFP_STATUS_CHANNELS } from "@/features/telecom/lib/canal-hierarchy";
import { fetchSpecCanalStatusMatrix, fetchSpecStatusStats } from "@/features/telecom/lib/queries";
import { type ChannelDef, VOUCHER_FOR_PAYMENT } from "@/features/telecom/lib/report-engine";
import type { ColumnMapping } from "@/features/telecom/types";

/** Product status policy belongs to the telecom feature, not the page. */
export function channelStatusProfile(
  channels: ChannelDef[],
): "standard" | "voucherForPayment" | "mixed" {
  const voucherCount = channels.filter(
    (channel) => VOUCHER_FOR_PAYMENT.includes(channel) || VFP_STATUS_CHANNELS.includes(channel),
  ).length;
  if (voucherCount === 0) return "standard";
  return voucherCount === channels.length ? "voucherForPayment" : "mixed";
}

export function fetchChannelStatusStats(
  tableName: string,
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  mapping?: ColumnMapping,
  availableCols?: Set<string>,
) {
  return fetchSpecStatusStats(
    tableName,
    channels,
    dateFrom,
    dateTo,
    mapping,
    availableCols,
    channelStatusProfile(channels) === "voucherForPayment" ? "voucherForPayment" : "standard",
  );
}

export function fetchChannelStatusMatrix(
  tableName: string,
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
  mapping?: ColumnMapping,
  availableCols?: Set<string>,
) {
  return fetchSpecCanalStatusMatrix(
    tableName,
    channels,
    dateFrom,
    dateTo,
    mapping,
    availableCols,
    channelStatusProfile(channels),
  );
}
