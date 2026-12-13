import { createFileRoute } from "@tanstack/react-router";
import DocumentEditorScreen from "@/adapters/documents/document-editor-screen";

export const Route = createFileRoute("/dashboard/document/$exportId")({
  component: DocumentEditorPage,
});

function DocumentEditorPage() {
  const { exportId } = Route.useParams();
  return <DocumentEditorScreen exportId={exportId} />;
}
