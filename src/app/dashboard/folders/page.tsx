import FoldersScreen from "@/features/folders/screens/FoldersScreen";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string | string[] }>;
}) {
  const folder = (await searchParams).folder;
  const initialFolderId = typeof folder === "string" ? folder : null;
  return <FoldersScreen key={initialFolderId ?? "root"} initialFolderId={initialFolderId} />;
}
