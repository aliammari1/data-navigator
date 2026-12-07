"use client";

import { useEffect } from "react";
import { telecomCollabHost } from "../host-shell-ports";

const SECTION_ID = "status-config";

export function useStatusConfigPresence() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const collab = telecomCollabHost.get();
    collab.publishPresence({
      sectionId: SECTION_ID,
      page: `${window.location.pathname}${window.location.search}`,
    });
    return () => {
      collab.clearSectionCursor();
    };
  }, []);
}

export { SECTION_ID as STATUS_CONFIG_SECTION_ID };
