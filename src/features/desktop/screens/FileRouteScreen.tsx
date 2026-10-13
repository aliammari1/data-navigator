"use client";

import { useDesktopFiles } from "@/features/desktop/store/desktop-store";
import DocumentEditorScreen from "./DocumentEditorScreen";
import PdfViewerScreen from "./PdfViewerScreen";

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
