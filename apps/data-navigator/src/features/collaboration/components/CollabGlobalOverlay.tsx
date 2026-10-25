"use client";

import { Radio, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { acceptFollowMe, declineFollowMe } from "@/platform/lan/lan-collab";
import { useFollowModeController, useFollowStore } from "../hooks/use-follow-mode";
import { useFollowRequest } from "../hooks/use-follow-request";
import { FollowMeDialog } from "./FollowMeDialog";

export function CollabGlobalOverlay() {
  const router = useRouter();
  const incomingFollowRequest = useFollowRequest();
  const { isFollowing, followingPeerName, stopFollowing } = useFollowModeController();

  return (
    <>
      {incomingFollowRequest && (
        <FollowMeDialog
          key={incomingFollowRequest.ts}
          request={incomingFollowRequest}
          onAccept={() => {
            const req = incomingFollowRequest;
            acceptFollowMe(req);
            useFollowStore
              .getState()
              .startFollowing({ id: req.fromPeerId, name: req.fromPeerName });
            router.push(req.toPage);
          }}
          onDecline={() => {
            declineFollowMe(incomingFollowRequest);
          }}
        />
      )}

      <AnimatePresence>
        {isFollowing && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-16 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-full border border-primary/30 bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-lg backdrop-blur"
          >
            <Radio className="size-3.5 animate-pulse text-primary-foreground" />
            <span>Following {followingPeerName}</span>
            <button
              type="button"
              onClick={stopFollowing}
              className="ml-1 inline-flex items-center gap-1 rounded-full bg-primary-foreground/20 px-2 py-0.5 text-[11px] hover:bg-primary-foreground/30 transition-colors"
            >
              <X className="size-3" /> Stop following
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
