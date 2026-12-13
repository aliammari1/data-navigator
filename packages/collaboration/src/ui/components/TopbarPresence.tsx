"use client";

import { Avatar, AvatarFallback } from "@dn/ui/avatar";
import { Button } from "@dn/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dn/ui/tooltip";
import { cn } from "@dn/ui/utils";
import { MessageSquare, Radio, Users } from "lucide-react";
import { type ComponentType, type ReactNode, useMemo, useSyncExternalStore } from "react";
import { useCursorChatStore } from "../../client/index.js";
import {
  broadcastFollowMe,
  getLANPeers,
  getLANStatus,
  type LANPeer,
  type LANStatus,
  readLANSettings,
  subscribeLAN,
  usePathname,
  useRouter,
} from "../../host/index.js";
import { useFollowStore } from "../hooks/use-follow-mode.js";

/** Router anchor supplied by the host. */
type PresenceLink = ComponentType<{
  href: string;
  title?: string;
  className?: string;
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

/** Topbar peer presence, follow-me and cursor-chat entry points for the live LAN session. */
export function TopbarPresence({ Link }: { Link: PresenceLink }) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useSyncExternalStore(subscribeLAN, getLANStatus, () => "off" as LANStatus);
  const peers = useSyncExternalStore(subscribeLAN, getLANPeers, getEmptyPeers);
  const settings = useMemo(() => (typeof window !== "undefined" ? readLANSettings() : null), []);
  const myId = settings?.peer?.id;
  const isHost = settings?.peer?.role === "host";

  const otherPeers = useMemo(() => peers.filter((p) => p.id !== myId), [peers, myId]);

  const followingPeerId = useFollowStore((s) => s.followingPeerId);
  const followingPeerName = useFollowStore((s) => s.followingPeerName);
  const startFollowing = useFollowStore((s) => s.startFollowing);
  const stopFollowing = useFollowStore((s) => s.stopFollowing);

  const connected = status === "connected";

  if (!connected && otherPeers.length === 0) return null;

  return (
    <div className="flex items-center gap-1.5">
      {/* If currently following someone, show quick status pill */}
      {followingPeerId && (
        <button
          type="button"
          onClick={stopFollowing}
          title="Click to stop following"
          className="hidden sm:inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors"
        >
          <Radio className="size-3 animate-pulse" />
          <span>Following {followingPeerName}</span>
          <span className="ml-1 text-[10px] text-muted-foreground hover:text-foreground">✕</span>
        </button>
      )}

      {/* Host broadcast button */}
      {isHost && otherPeers.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (pathname) broadcastFollowMe(pathname);
              }}
              className="hidden lg:inline-flex h-7 items-center gap-1 rounded-lg border-primary/30 bg-primary/10 px-2 text-[11px] font-medium text-primary hover:bg-primary/20"
            >
              <Radio className="size-3 text-primary" />
              Bring all here
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            Ask all collaborators to navigate to this page
          </TooltipContent>
        </Tooltip>
      )}

      {/* Real-time cursor chat trigger */}
      {connected && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={(e) => {
                useCursorChatStore.getState().openChat({ x: e.clientX, y: e.clientY });
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border-border/70 bg-background/50 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent/60"
              aria-label="Chat curseur (C ou Alt+C)"
            >
              <MessageSquare className="size-3 text-primary" />
              <span>Chat</span>
              <kbd className="text-[9px] font-mono px-1 rounded bg-muted border border-border/60">
                C
              </kbd>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            Écrire un message en direct sous votre curseur (raccourcis: C ou Alt+C)
          </TooltipContent>
        </Tooltip>
      )}

      {/* Avatars */}
      {otherPeers.length > 0 ? (
        <div className="flex items-center -space-x-1.5">
          {otherPeers.slice(0, 4).map((peer) => {
            const isFollowing = followingPeerId === peer.id;
            const canJump = Boolean(peer.page?.startsWith("/dashboard"));
            const color = peer.color && SAFE_COLOR.test(peer.color) ? peer.color : undefined;

            return (
              <Tooltip key={peer.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      if (isFollowing) {
                        stopFollowing();
                      } else {
                        startFollowing({ id: peer.id, name: peer.name });
                        if (canJump && peer.page) router.push(peer.page);
                      }
                    }}
                    className={cn(
                      "relative rounded-full transition-transform hover:z-10 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      isFollowing &&
                        "z-10 ring-2 ring-primary ring-offset-1 ring-offset-background",
                    )}
                  >
                    <Avatar className="size-6 border border-background">
                      <AvatarFallback
                        className="text-[10px] font-bold text-white"
                        style={color ? { backgroundColor: color } : { backgroundColor: "#3b82f6" }}
                      >
                        {initials(peer.name)}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs">
                  <p className="font-semibold">{peer.name}</p>
                  <p className="text-muted-foreground text-[10px]">
                    {peer.role} · {peer.page || "In session"}
                  </p>
                  <p className="text-primary text-[10px] font-medium mt-0.5">
                    {isFollowing ? "Click to stop following" : "Click to follow"}
                  </p>
                </TooltipContent>
              </Tooltip>
            );
          })}
          {otherPeers.length > 4 && (
            <span className="flex size-6 items-center justify-center rounded-full border border-background bg-muted text-[10px] font-semibold text-muted-foreground">
              +{otherPeers.length - 4}
            </span>
          )}
        </div>
      ) : (
        <Link
          href="/dashboard/collaborative"
          title="Session LAN active — 1 participant"
          className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors"
        >
          <span className="size-1.5 rounded-full bg-emerald-500" />
          <Users className="size-3" />
          <span className="hidden sm:inline">Collab active</span>
        </Link>
      )}
    </div>
  );
}
