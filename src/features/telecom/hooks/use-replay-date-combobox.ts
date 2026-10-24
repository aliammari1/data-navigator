"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { filterReplayDates } from "@/features/telecom/lib/telecom-view-models";

const dateOptionFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function useReplayDateCombobox(
  replayDates: string[],
  onReplayDateChange: (date: string | null) => void,
) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  const filteredDates = useMemo(
    () =>
      filterReplayDates(replayDates, search, (date) =>
        dateOptionFormatter.format(new Date(`${date}T00:00:00Z`)),
      ),
    [replayDates, search],
  );

  const selectDate = (date: string | null) => {
    onReplayDateChange(date);
    setOpen(false);
    setSearch("");
  };

  return {
    open,
    setOpen,
    search,
    setSearch,
    containerRef,
    inputRef,
    filteredDates,
    selectDate,
  };
}
