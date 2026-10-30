import FileRouteScreen from "@/features/desktop/screens/FileRouteScreen";

export default async function Page({ params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  return <FileRouteScreen fileId={fileId} />;
}
