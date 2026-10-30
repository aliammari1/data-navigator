"use client";

import { useEffect, useMemo, useState } from "react";
import { buildCustomerHourlyOption } from "@/features/telecom/lib/chart-options";
import {
  customerProfileCards,
  customerStatusSegments,
  customerTransactionRows,
} from "@/features/telecom/lib/customer-profile-view-model";
import type * as Types from "@/features/telecom/types";

const TX_PAGE = 10;

export function useCustomerProfile(
  msisdn: string,
  m: Types.ColumnMapping,
  fetchCustomerProfile: (
    mapping: Types.ColumnMapping,
    msisdn: string,
  ) => Promise<Types.CustomerProfileData | null>,
) {
  const [profile, setProfile] = useState<Types.CustomerProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [txPage, setTxPage] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: msisdn + mapping per open
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchCustomerProfile(m, msisdn)
      .then((r) => {
        if (!cancelled) setProfile(r);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [msisdn]);

  const txRows = profile?.recentTx ?? [];
  const pageTx = useMemo(
    () => customerTransactionRows(txRows, m, txPage, TX_PAGE),
    [txRows, m, txPage],
  );
  const cards = useMemo(() => (profile ? customerProfileCards(profile) : null), [profile]);
  const statusSegments = useMemo(() => (profile ? customerStatusSegments(profile) : []), [profile]);
  const hourlyOption = useMemo(
    () => (profile ? buildCustomerHourlyOption(profile.hourly, profile.peakHour) : null),
    [profile],
  );

  return {
    profile,
    loading,
    txPage,
    setTxPage,
    txPageSize: TX_PAGE,
    txTotal: txRows.length,
    pageTx,
    cards,
    statusSegments,
    hourlyOption,
  };
}
