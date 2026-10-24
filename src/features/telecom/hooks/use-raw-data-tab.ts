"use client";

import { useMemo, useState } from "react";
import { uniqueFieldValues } from "@/features/telecom/lib/raw-data-view-model";
import type * as Types from "@/features/telecom/types";

export function useRawDataTab(operators: Types.OperatorRow[], regions: Types.RegionRow[]) {
  const [filters, setFilters] = useState<Types.FilterState>({
    status: "",
    canal: "",
    region: "",
    operator: "",
    search: "",
    minAmount: "",
    maxAmount: "",
    hourFrom: "",
    hourTo: "",
  });
  const [selectedMsisdn, setSelectedMsisdn] = useState<string | null>(null);

  const operatorOptions = useMemo(
    () => uniqueFieldValues(operators, (o) => o.operator),
    [operators],
  );
  const regionOptions = useMemo(() => uniqueFieldValues(regions, (r) => r.region), [regions]);

  return {
    filters,
    setFilters,
    selectedMsisdn,
    setSelectedMsisdn,
    operatorOptions,
    regionOptions,
  };
}
