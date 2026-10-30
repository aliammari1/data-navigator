"use client";

import { useEffect } from "react";

export function useDataGridInfiniteScroll({
  virtualItems,
  loadedCount,
  total,
  loadMore,
}: {
  virtualItems: { index: number }[];
  loadedCount: number;
  total: number;
  loadMore: () => void;
}) {
  useEffect(() => {
    const last = virtualItems[virtualItems.length - 1];
    if (!last) return;
    if (last.index >= loadedCount - 1 && loadedCount < total) {
      loadMore();
    }
  }, [virtualItems, loadedCount, total, loadMore]);
}
