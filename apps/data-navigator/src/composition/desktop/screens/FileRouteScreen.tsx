import DocumentEditorScreen from "@/adapters/documents/document-editor-screen";
import PdfViewerScreen from "@/adapters/documents/pdf-viewer-screen";
import { useDesktopFiles } from "@/core/stores/desktop-store";

export default function FileRouteScreen({ fileId }: { fileId: string }) {
  const file = useDesktopFiles().find((item) => item.id === fileId);
  if (!file) {
    return (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        Fichier introuvable.
      </div>
    );
  }
  if (file.kind === "pdf") {
    return <PdfViewerScreen fileId={fileId} file={file} exportId={file.exportId} />;
  }
  return <DocumentEditorScreen fileId={fileId} file={file} exportId={file.exportId} />;
}
