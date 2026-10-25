import PdfViewerScreen from "@/features/desktop/screens/PdfViewerScreen";

export default async function Page({ params }: { params: Promise<{ exportId: string }> }) {
  const { exportId } = await params;
  return <PdfViewerScreen exportId={exportId} />;
}
