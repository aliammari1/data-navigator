"use client";

import { useEffect, useMemo, useState } from "react";
import {
  confirmStatusAssignments,
  emptyStatusAssignments,
  getUnknownStatusView,
  pendingStatusKey,
} from "@/features/telecom/lib/status-mapping-domain";
import type * as Types from "@/features/telecom/types";

export function useUnknownStatusDialog(
  pending: Types.StatusMapping[],
  rawStatuses: Types.RawStatusRow[],
  onConfirm: (confirmed: Types.StatusMapping[]) => void,
) {
  const [assignments, setAssignments] = useState<Record<string, Types.StatusSemantic | "">>(() =>
    emptyStatusAssignments(pending),
  );
  const [openComboboxFor, setOpenComboboxFor] = useState<string | null>(null);

  const pendingSignature = pendingStatusKey(pending);
  // biome-ignore lint/correctness/useExhaustiveDependencies: pendingSignature uniquely fingerprints pending items array
  useEffect(() => {
    setAssignments(emptyStatusAssignments(pending));
    setOpenComboboxFor(null);
  }, [pendingSignature]);

  const statusView = useMemo(
    () => getUnknownStatusView(pending, rawStatuses, assignments),
    [pending, rawStatuses, assignments],
  );

  const handleConfirm = () => {
    if (!statusView.canConfirm) return;
    onConfirm(confirmStatusAssignments(pending, assignments));
  };

  return {
    assignments,
    setAssignments,
    openComboboxFor,
    setOpenComboboxFor,
    statusView,
    handleConfirm,
  };
}
