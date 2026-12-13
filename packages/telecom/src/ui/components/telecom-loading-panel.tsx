"use client";

import { ScreenLoading } from "@dn/desktop/ui";

/** Centered loading state shown while a telecom report tab waits for its table. */
export function TelecomLoadingPanel({ label }: { label: string }) {
  return <ScreenLoading label={label} className="py-20" />;
}
