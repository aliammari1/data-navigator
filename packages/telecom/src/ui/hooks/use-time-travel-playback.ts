"use client";

import { useEffect, useRef } from "react";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";

export function useTimeTravelPlayback() {
  const isPlayingScrubber = useTelecomTimeStore((s) => s.isPlayingScrubber);
  const playbackSpeed = useTelecomTimeStore((s) => s.playbackSpeed);
  const setSelectedHour = useTelecomTimeStore((s) => s.setSelectedHour);
  const selectedHour = useTelecomTimeStore((s) => s.selectedHour);

  const hourRef = useRef(selectedHour);
  hourRef.current = selectedHour;

  useEffect(() => {
    if (!isPlayingScrubber) return;

    const delay = Math.round(1000 / playbackSpeed);
    const interval = setInterval(() => {
      const current = hourRef.current;
      const next = current === null ? 8 : (current + 1) % 24;
      setSelectedHour(next, true);
    }, delay);

    return () => clearInterval(interval);
  }, [isPlayingScrubber, playbackSpeed, setSelectedHour]);
}
