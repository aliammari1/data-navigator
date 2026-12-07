"use client";

import { useMemo, useState } from "react";
import type { DashboardCardItem } from "../components/draggable-auto-grid";
import {
  readOverviewCardOrder,
  saveOverviewCardOrder,
  sortCardsBySavedOrder,
} from "../overview-tab-view-model";

export function useOverviewTabCardOrder(
  defaultCards: DashboardCardItem[],
  widgetCards: DashboardCardItem[],
) {
  const [cardOrder, setCardOrder] = useState<string[]>(readOverviewCardOrder);

  const cards = useMemo(
    () => sortCardsBySavedOrder([...defaultCards, ...widgetCards], cardOrder),
    [defaultCards, widgetCards, cardOrder],
  );

  const persistCardOrder = (nextOrder: string[]) => {
    setCardOrder(nextOrder);
    saveOverviewCardOrder(nextOrder);
  };

  return { cards, persistCardOrder };
}
