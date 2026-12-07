import { createFileRoute } from "@tanstack/react-router";
import FileRouteScreen from "@/composition/desktop/screens/FileRouteScreen";

export const Route = createFileRoute("/dashboard/file/$fileId")({
  component: FilePage,
});

function FilePage() {
  const { fileId } = Route.useParams();
  return <FileRouteScreen fileId={fileId} />;
}
