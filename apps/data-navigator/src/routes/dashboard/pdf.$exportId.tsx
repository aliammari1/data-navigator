import { createFileRoute } from "@tanstack/react-router";
import PdfViewerScreen from "@/adapters/documents/pdf-viewer-screen";

export const Route = createFileRoute("/dashboard/pdf/$exportId")({
  component: PdfViewerPage,
});

function PdfViewerPage() {
  const { exportId } = Route.useParams();
  return <PdfViewerScreen exportId={exportId} />;
}
