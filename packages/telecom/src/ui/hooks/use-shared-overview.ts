"use client";

import { useEffect, useMemo, useState } from "react";
import { CANAL_CONFIG } from "../../domain/canal-config";
import type * as Types from "../../domain/types";
import { telecomCollabHost } from "../host-shell-ports";

export interface SharedOverviewSnapshot {
  version: 1;
  presenterId: string;
  presenterName: string;
  updatedAt: number;
  fileName: string;
  reportDate: string;
  kpi: Types.KPISummary;
  canals: Array<Omit<Types.CanalSummary, "icon">>;
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  operators?: Types.OperatorRow[];
  regions?: Types.RegionRow[];
  rawStatuses?: Types.RawStatusRow[];
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}

function rehydrateCanals(canals: Array<Omit<Types.CanalSummary, "icon">>): Types.CanalSummary[] {
  return canals.map((canal) => ({
    ...canal,
    icon: CANAL_CONFIG[canal.key]?.icon ?? CANAL_CONFIG.bill_payment.icon,
  }));
}

function parseSnapshot(raw: string | undefined): SharedOverviewSnapshot | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as SharedOverviewSnapshot;
    if (parsed.version !== 1 || !parsed.kpi) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function useSharedOverview({
  enabled,
  fileName,
  reportDate,
  kpi,
  canals,
  hourly,
  statusData,
  operators,
  regions,
  rawStatuses,
  leafStats,
}: {
  enabled: boolean;
  fileName: string;
  reportDate: string;
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  operators?: Types.OperatorRow[];
  regions?: Types.RegionRow[];
  rawStatuses?: Types.RawStatusRow[];
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const [remote, setRemote] = useState<SharedOverviewSnapshot | null>(null);
  const presenter = useMemo(() => telecomCollabHost.get().readLocalPeer(), []);
  const collaborationEnabled = telecomCollabHost.get().useCollaborationEnabled();

  useEffect(() => {
    if (!collaborationEnabled) {
      setRemote(null);
      return;
    }

    const cleanups: (() => void)[] = [];

    telecomCollabHost
      .get()
      .loadCollabSync()
      .then(({ sharedOverview, startCollabSync, transact }) => {
        cleanups.push(startCollabSync());

        const observe = () => {
          const snapshot = parseSnapshot(sharedOverview.get("snapshot"));
          if (!snapshot || snapshot.presenterId === presenter.id) return;
          setRemote(snapshot);
        };

        sharedOverview.observe(observe);
        cleanups.push(() => sharedOverview.unobserve(observe));
        observe();

        if (!enabled || !kpi) return;

        const snapshot: SharedOverviewSnapshot = {
          version: 1,
          presenterId: presenter.id,
          presenterName: presenter.name,
          updatedAt: Date.now(),
          fileName,
          reportDate,
          kpi,
          canals: canals.map(({ icon: _icon, ...canal }) => canal),
          hourly,
          statusData,
          ...(operators ? { operators } : {}),
          ...(regions ? { regions } : {}),
          ...(rawStatuses ? { rawStatuses } : {}),
          ...(leafStats ? { leafStats } : {}),
        };

        transact(() => {
          sharedOverview.set("snapshot", JSON.stringify(snapshot));
          sharedOverview.set("updatedAt", String(Date.now()));
        });
      })
      .catch(() => {
        // Import failed — cleanups array stays empty, nothing to do
      });

    return () => {
      cleanups.forEach((fn) => {
        fn();
      });
    };
  }, [
    collaborationEnabled,
    enabled,
    fileName,
    hourly,
    kpi,
    canals,
    presenter.id,
    presenter.name,
    reportDate,
    statusData,
    operators,
    regions,
    rawStatuses,
    leafStats,
  ]);

  return {
    remoteOverview: remote
      ? {
          ...remote,
          canals: rehydrateCanals(remote.canals),
          operators: remote.operators ?? [],
          regions: remote.regions ?? [],
          rawStatuses: remote.rawStatuses ?? [],
          leafStats: remote.leafStats,
        }
      : null,
  };
}
