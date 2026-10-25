"use client";

import { Users, Wifi, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RoomProvider } from "@/features/collaboration/lib/room-provider";
import CollaborationScreen from "@/features/collaboration/screens/CollaborationScreen";
import { useFeatureAvailability } from "@/features/dashboard-shell/shell/feature-composition";
import { readLANSettings, subscribeLAN } from "@/platform/lan/lan-collab";
import { setRuntimeMode, useRuntimeMode } from "@/platform/runtime-mode";

export default function Page() {
  const isCollabAvailable = useFeatureAvailability("collaboration");
  const online = useRuntimeMode((s) => s.mode === "online");
  const [roomId, setRoomId] = useState(() => readLANSettings().room || "telecom-default");
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    return subscribeLAN(() => {
      const current = readLANSettings().room;
      if (current) {
        setRoomId((prev) => (prev !== current ? current : prev));
      }
    });
  }, []);

  const handleGoOnline = async () => {
    setActivating(true);
    try {
      await setRuntimeMode("online");
    } finally {
      setActivating(false);
    }
  };

  if (!isCollabAvailable) {
    return (
      <div
        data-testid="collab-disabled-fallback"
        className="flex h-full min-h-[400px] flex-col items-center justify-center p-6 text-center"
      >
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Users className="size-7" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Fonctionnalité Collaboration Désactivée
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          La fonctionnalité de collaboration en temps réel n&apos;est pas disponible ou est
          désactivée dans la composition actuelle de l&apos;application.
        </p>
      </div>
    );
  }

  if (!online) {
    return (
      <div className="flex h-full min-h-[400px] flex-col items-center justify-center p-6 text-center">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <WifiOff className="size-7" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">
          Workspace is in Offline Mode
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Collaboration requires Online mode to synchronize edits, cursor positions, comments, and
          live presence across LAN peers.
        </p>
        <Button type="button" onClick={handleGoOnline} disabled={activating} className="mt-6 gap-2">
          <Wifi className="size-4" />
          {activating ? "Activating Online Mode…" : "Switch to Online Mode"}
        </Button>
      </div>
    );
  }

  return (
    <RoomProvider roomId={roomId}>
      <CollaborationScreen />
    </RoomProvider>
  );
}
