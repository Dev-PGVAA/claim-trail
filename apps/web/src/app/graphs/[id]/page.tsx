import { GraphShareView } from "@/components/explorer";
import { getRepository } from "@/server/repository";
import { isBuiltInDemoId, isPublicDemoMode } from "@/server/runtime-mode";
import { notFound } from "next/navigation";

export default async function GraphPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let decodedId: string;
  try { decodedId = decodeURIComponent(id); } catch { notFound(); }
  const publicDemoMode = isPublicDemoMode();
  if (publicDemoMode && !isBuiltInDemoId(decodedId)) notFound();
  const analysis = await getRepository().get(decodedId);
  if (!analysis) notFound();
  return <GraphShareView analysis={analysis} publicDemoMode={publicDemoMode}/>;
}
