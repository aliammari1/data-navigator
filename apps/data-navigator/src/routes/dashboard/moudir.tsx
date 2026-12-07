import { MoudirChatScreen } from "@dn/ai-assistant/components";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/moudir")({
  component: Page,
});

function Page() {
  return <MoudirChatScreen />;
}
