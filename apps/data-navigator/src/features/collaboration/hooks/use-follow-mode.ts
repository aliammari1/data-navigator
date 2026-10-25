"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { create } from "zustand";
import { getLANPeers, subscribeLAN } from "@/platform/lan/lan-collab";

interface FollowState {
  followingPeerId: string | null;
  followingPeerName: string | null;
  startFollowing: (peer: { id: string; name: string }) => void;
  stopFollowing: () => void;
}

export const useFollowStore = create<FollowState>((set) => ({
  followingPeerId: null,
  followingPeerName: null,
  startFollowing: (peer) => set({ followingPeerId: peer.id, followingPeerName: peer.name }),
  stopFollowing: () => set({ followingPeerId: null, followingPeerName: null }),
}));

export function useFollowModeController() {
  const router = useRouter();
  const pathname = usePathname();
  const followingPeerId = useFollowStore((s) => s.followingPeerId);
  const followingPeerName = useFollowStore((s) => s.followingPeerName);
  const stopFollowing = useFollowStore((s) => s.stopFollowing);
  const lastNavigatedPageRef = useRef<string>("");

  useEffect(() => {
    if (!followingPeerId) return;

    const syncWithTargetPeer = () => {
      const peers = getLANPeers();
      const target = peers.find((p) => p.id === followingPeerId);
      if (!target) return;
      if (
        target.page?.startsWith("/dashboard") &&
        target.page !== pathname &&
        target.page !== lastNavigatedPageRef.current
      ) {
        lastNavigatedPageRef.current = target.page;
        router.push(target.page);
      }
    };

    syncWithTargetPeer();
    return subscribeLAN(syncWithTargetPeer);
  }, [followingPeerId, pathname, router]);

  return {
    followingPeerId,
    followingPeerName,
    isFollowing: Boolean(followingPeerId),
    stopFollowing,
  };
}
