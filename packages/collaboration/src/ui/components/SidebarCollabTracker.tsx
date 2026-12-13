"use client";

import { Avatar, AvatarFallback } from "@dn/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dn/ui/tooltip";
import { cn } from "@dn/ui/utils";
import { Users } from "lucide-react";
import { type ComponentType, type ReactNode, useMemo, useSyncExternalStore } from "react";
import {
  getLANPeers,
  getLANStatus,
  type LANPeer,
  type LANStatus,
  readLANSettings,
  subscribeLAN,
  usePathname,
} from "../../host/index.js";

/** Router anchor supplied by the host. */
type TrackerLink = ComponentType<{
  href: string;
  className?: string;
  "aria-label"?: string;
  children?: ReactNode;
}>;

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

/**
 * Sidebar collaboration widget: LAN status and peer avatars. `visible` is the host's decision that
 * collaboration is online and composed; the widget renders nothing otherwise.
 */
export function SidebarCollabTracker({
  collapsed,
  visible,
  Link,
}: {
  collapsed: boolean;
  visible: boolean;
  Link: TrackerLink;
}) {
  const pathname = usePathname();
  const status = useSyncExternalStore(subscribeLAN, getLANStatus, () => "off" as LANStatus);
  const peers = useSyncExternalStore(subscribeLAN, getLANPeers, getEmptyPeers);
  const settings = useMemo(() => (typeof window !== "undefined" ? readLANSettings() : null), []);
  const myId = settings?.peer?.id;

  const isConnected = status === "connected";

  if (!visible) {
    return null;
  }

  const otherPeers = peers.filter((p) => p.id !== myId);
  const totalCount = peers.length > 0 ? peers.length : isConnected ? 1 : 0;
  const isCollabPage = pathname === "/dashboard/collaborative";

  if (collapsed) {
    return (
      <div className="flex-none px-2 py-1.5 flex justify-center border-t border-sidebar-border/60">
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href="/dashboard/collaborative"
              aria-label="Collaboration multi-utilisateurs"
              className={cn(
                "relative flex size-9 items-center justify-center rounded-xl transition-all duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar",
                isCollabPage
                  ? "bg-primary/12 text-primary font-semibold shadow-xs ring-1 ring-primary/20"
                  : isConnected
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                    : "text-muted-foreground/80 hover:bg-accent/60 hover:text-foreground",
              )}
            >
              <Users className="size-4" />
              {isConnected && (
                <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-bold text-white shadow-xs">
                  {totalCount > 9 ? "9+" : totalCount}
                </span>
              )}
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right" className="text-xs max-w-56">
            <div className="font-semibold flex items-center gap-1.5">
              <span
                className={cn(
                  "size-2 rounded-full",
                  isConnected ? "bg-emerald-500" : "bg-muted-foreground",
                )}
              />
              {isConnected ? "Collaboration active" : "Mode connecté"}
            </div>
            {otherPeers.length > 0 ? (
              <div className="mt-1 space-y-0.5 text-muted-foreground text-[11px]">
                <p className="font-medium text-foreground">
                  {otherPeers.length} collaborateur(s) connecté(s):
                </p>
                {otherPeers.slice(0, 3).map((p) => (
                  <p key={p.id} className="truncate">
                    · {p.name} ({p.role})
                  </p>
                ))}
                {otherPeers.length > 3 && <p>· +{otherPeers.length - 3} autres</p>}
              </div>
            ) : isConnected ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">1 participant (local)</p>
            ) : (
              <p className="mt-0.5 text-[11px] text-muted-foreground">Ouvrir l'espace d'équipe</p>
            )}
            <p className="mt-1 text-[10px] text-primary font-medium">Cliquer pour ouvrir</p>
          </TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <div className="flex-none px-2.5 py-2 border-t border-sidebar-border/60">
      <Link
        href="/dashboard/collaborative"
        className={cn(
          "group block rounded-xl border p-2.5 transition-all duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar",
          isCollabPage
            ? "border-primary/30 bg-primary/10 shadow-xs"
            : isConnected
              ? "border-emerald-500/20 bg-emerald-500/5 hover:border-emerald-500/40 hover:bg-emerald-500/10"
              : "border-border/60 bg-accent/30 hover:border-border hover:bg-accent/60",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={cn(
                "flex size-7 flex-none items-center justify-center rounded-lg transition-colors",
                isConnected
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 group-hover:scale-105"
                  : "bg-muted text-muted-foreground",
              )}
            >
              <Users className="size-3.5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-sidebar-foreground flex items-center gap-1.5">
                <span>{isConnected ? "Session LAN" : "Collaboration"}</span>
                {isConnected && <span className="size-1.5 rounded-full bg-emerald-500" />}
              </div>
              <p className="truncate text-[10.5px] text-muted-foreground">
                {isConnected ? `${totalCount} participant${totalCount > 1 ? "s" : ""}` : "Local"}
              </p>
            </div>
          </div>
          {isConnected && (
            <span className="flex-none rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              En direct
            </span>
          )}
        </div>

        {/* Other peers avatar stack */}
        {otherPeers.length > 0 && (
          <div className="mt-2.5 flex items-center justify-between border-t border-sidebar-border/40 pt-2">
            <div className="flex items-center -space-x-1.5">
              {otherPeers.slice(0, 4).map((peer) => {
                const color = peer.color && SAFE_COLOR.test(peer.color) ? peer.color : undefined;
                return (
                  <Avatar key={peer.id} className="size-5 border border-background shadow-xs">
                    <AvatarFallback
                      className="text-[9px] font-bold text-white"
                      style={color ? { backgroundColor: color } : { backgroundColor: "#3b82f6" }}
                    >
                      {initials(peer.name)}
                    </AvatarFallback>
                  </Avatar>
                );
              })}
              {otherPeers.length > 4 && (
                <span className="flex size-5 items-center justify-center rounded-full border border-background bg-muted text-[9px] font-semibold text-muted-foreground">
                  +{otherPeers.length - 4}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium text-muted-foreground group-hover:text-primary transition-colors">
              Espace d'équipe →
            </span>
          </div>
        )}
      </Link>
    </div>
  );
}
