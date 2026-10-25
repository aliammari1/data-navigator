"use client";

import { useEffect } from "react";
import { clearSectionCursor, publishPresence } from "@/platform/lan/lan-collab";

const SECTION_ID = "status-config";

export function useStatusConfigPresence() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    publishPresence({
      sectionId: SECTION_ID,
      page: `${window.location.pathname}${window.location.search}`,
    });
    return () => {
      clearSectionCursor();
    };
  }, []);
}

export { SECTION_ID as STATUS_CONFIG_SECTION_ID };
