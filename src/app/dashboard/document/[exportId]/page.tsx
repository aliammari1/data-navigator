import DocumentEditorScreen from "@/features/desktop/screens/DocumentEditorScreen";

export default async function Page({ params }: { params: Promise<{ exportId: string }> }) {
  const { exportId } = await params;
  return <DocumentEditorScreen exportId={exportId} />;
}
