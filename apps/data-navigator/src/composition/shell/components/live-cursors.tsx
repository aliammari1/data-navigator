import { type LiveCursorsHost, LiveCursors as PortableLiveCursors } from "@dn/collaboration/ui";
import { useLocation } from "@tanstack/react-router";
import {
  clearPointer,
  getLANAwareness,
  getLANStatus,
  publishPointer,
  publishPresence,
  publishSelection,
  subscribeLAN,
} from "@/adapters/lan/lan-collab";

const host: LiveCursorsHost = {
  getAwareness: getLANAwareness,
  getStatus: getLANStatus,
  subscribe: subscribeLAN,
  publishPointer,
  clearPointer,
  publishPage: (page) => publishPresence({ page }),
  publishSelection,
};

export function LiveCursors() {
  return (
    <PortableLiveCursors
      host={host}
      pathname={useLocation({ select: (location) => location.pathname })}
    />
  );
}
