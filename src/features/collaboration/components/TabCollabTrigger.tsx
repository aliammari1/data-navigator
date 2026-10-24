"use client";

import { SlidersHorizontal } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  sectionIdFromHref,
  useTabCollabDialogStore,
} from "@/features/collaboration/stores/tab-collab-dialog-store";
import {
  getLANPeers,
  type LANPeer,
  readLANSettings,
  subscribeLAN,
} from "@/platform/lan/lan-collab";
import { useCollaborationEnabled } from "@/platform/runtime-mode";
import { cn } from "@/shared/utils";

const EMPTY_PEERS: LANPeer[] = [];
const getEmptyPeers = () => EMPTY_PEERS;

const SAFE_COLOR = /^#[0-9a-f]{3,8}$/i;

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");
}

export function TabCollabTrigger({
  href,
  title,
  active = false,
  compact = false,
  className,
}: {
  href: string;
  title: string;
  active?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const collaborationEnabled = useCollaborationEnabled();
  const openDialog = useTabCollabDialogStore((s) => s.openDialog);
  const peers = useSyncExternalStore(subscribeLAN, getLANPeers, getEmptyPeers);
  const settings = useMemo(() => (typeof window !== "undefined" ? readLANSettings() : null), []);
  const myId = settings?.peer?.id;

  const peersOnTab = useMemo(
    () =>
      peers.filter(
        (p) => p.id !== myId && (p.page === href || (Boolean(p.page) && p.page?.startsWith(href))),
      ),
    [peers, myId, href],
  );

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openDialog({
      title,
      href,
      sectionId: sectionIdFromHref(href),
    });
  };

  const hasPeers = peersOnTab.length > 0;

  if (!collaborationEnabled) {
    return null;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={handleClick}
          aria-label={`Collaboration pour ${title}`}
          className={cn(
            "relative inline-flex items-center justify-center transition-all duration-150 rounded-lg",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            compact ? "size-6" : "size-6",
            hasPeers
              ? "text-primary hover:bg-primary/20"
              : cn(
                  "text-muted-foreground/60 hover:text-foreground hover:bg-accent/80",
                  active ? "opacity-80 hover:opacity-100" : "opacity-0 group-hover:opacity-100",
                ),
            className,
          )}
        >
          {hasPeers ? (
            <div className="flex items-center -space-x-1">
              {peersOnTab.slice(0, 2).map((peer) => {
                const color = peer.color && SAFE_COLOR.test(peer.color) ? peer.color : undefined;
                return (
                  <Avatar key={peer.id} className="size-4 border border-background shadow-xs">
                    <AvatarFallback
                      className="text-[8px] font-bold text-white"
                      style={color ? { backgroundColor: color } : { backgroundColor: "#3b82f6" }}
                    >
                      {initials(peer.name)}
                    </AvatarFallback>
                  </Avatar>
                );
              })}
              <span className="relative flex size-2 ml-0.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
            </div>
          ) : (
            <SlidersHorizontal className="size-3.5" />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" className="text-xs">
        {hasPeers ? (
          <div>
            <p className="font-semibold text-emerald-500">
              {peersOnTab.length} collaborateur{peersOnTab.length > 1 ? "s" : ""} sur cet onglet
            </p>
            <p className="text-[10px] text-muted-foreground">
              {peersOnTab.map((p) => p.name).join(", ")}
            </p>
            <p className="text-[10px] text-primary mt-0.5">
              Ouvrir la collaboration sur cet onglet
            </p>
          </div>
        ) : (
          <div>
            <p className="font-medium">Collaboration — {title}</p>
            <p className="text-[10px] text-muted-foreground">Présence LAN et notes d&apos;équipe</p>
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
