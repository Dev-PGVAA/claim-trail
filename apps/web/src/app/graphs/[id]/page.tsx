import { GraphShareView } from "@/components/explorer";
import { getRepository } from "@/server/repository";
import { notFound } from "next/navigation";

export default async function GraphPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let decodedId: string;
  try { decodedId = decodeURIComponent(id); } catch { notFound(); }
  const analysis = await getRepository().get(decodedId);
  if (!analysis) notFound();
  return <GraphShareView analysis={analysis}/>;
}
