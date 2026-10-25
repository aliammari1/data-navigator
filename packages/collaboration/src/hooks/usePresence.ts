"use client";

import { useCollaboration } from "./CollaborationContext.js";

export function usePresence() {
  const { participants, currentUser, updatePresence } = useCollaboration();

  const setCursor = (x: number, y: number, page?: string) => {
    updatePresence({ cursor: { x, y, page } });
  };

  const setIdle = () => {
    updatePresence({ presence: "idle" });
  };

  const setActive = () => {
    updatePresence({ presence: "active" });
  };

  return {
    participants,
    currentUser,
    setCursor,
    setIdle,
    setActive,
  };
}
