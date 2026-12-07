import { createFileRoute } from "@tanstack/react-router";
import { Suspense } from "react";
import SettingsScreen from "@/adapters/settings/settings-screen";

export const Route = createFileRoute("/dashboard/settings")({
  component: Page,
});

function Page() {
  return (
    <Suspense fallback={null}>
      <SettingsScreen />
    </Suspense>
  );
}
