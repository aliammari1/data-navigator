"use client";

import { useEffect } from "react";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";

export function useOverviewTabMount() {
  const restoreDisplayMode = useTelecomTimeStore((s) => s.restoreDisplayMode);
  useEffect(() => restoreDisplayMode(), [restoreDisplayMode]);
}
