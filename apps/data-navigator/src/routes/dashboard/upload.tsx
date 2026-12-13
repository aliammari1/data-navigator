import { createFileRoute } from "@tanstack/react-router";
import DataImportScreen from "@/adapters/import/DataImportScreen";

export const Route = createFileRoute("/dashboard/upload")({
  component: Page,
});

function Page() {
  return <DataImportScreen />;
}
