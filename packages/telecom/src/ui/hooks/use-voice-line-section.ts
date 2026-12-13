"use client";

import { useMemo, useState } from "react";
import type { ChannelDef } from "../../domain/report-engine";
import {
  activeVoucherChannelsForSubtype,
  voiceLineSummaryGroups,
  voucherSubtypeTableTitle,
} from "../../domain/voice-line-view-model";

export function useVoiceLineSection(props: {
  ttcash: ChannelDef[];
  voucher: ChannelDef[];
  evoucherOnDemand?: ChannelDef[];
  legacyVoucher?: ChannelDef[];
  tbtVoucher?: ChannelDef[];
  lineType?: "fixe" | "mobile";
}) {
  const { ttcash, voucher, evoucherOnDemand, legacyVoucher, tbtVoucher, lineType = "fixe" } = props;
  const [voucherSubtype, setVoucherSubtype] = useState("all");

  const summaryGroups = useMemo(
    () =>
      voiceLineSummaryGroups({
        ttcash,
        voucher,
        evoucherOnDemand,
        legacyVoucher,
        tbtVoucher,
        lineType,
      }),
    [ttcash, voucher, evoucherOnDemand, legacyVoucher, tbtVoucher, lineType],
  );

  const activeVoucherChannels = useMemo(
    () =>
      activeVoucherChannelsForSubtype(
        voucherSubtype,
        voucher,
        evoucherOnDemand,
        legacyVoucher,
        tbtVoucher,
      ),
    [voucherSubtype, voucher, evoucherOnDemand, legacyVoucher, tbtVoucher],
  );

  const voucherSubtypeTitle = useMemo(
    () => voucherSubtypeTableTitle(voucherSubtype),
    [voucherSubtype],
  );

  const hasSubtypes = Boolean(legacyVoucher && tbtVoucher);

  return {
    voucherSubtype,
    setVoucherSubtype,
    summaryGroups,
    activeVoucherChannels,
    voucherSubtypeTitle,
    hasSubtypes,
  };
}
