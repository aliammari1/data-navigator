import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import FoldersScreen from "@/adapters/catalog/folders-screen-host";

const foldersSearchSchema = z.object({
  folder: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/dashboard/folders")({
  validateSearch: foldersSearchSchema,
  component: FoldersPage,
});

function FoldersPage() {
  const { folder } = Route.useSearch();
  return <FoldersScreen key={folder ?? "root"} initialFolderId={folder ?? null} />;
}
