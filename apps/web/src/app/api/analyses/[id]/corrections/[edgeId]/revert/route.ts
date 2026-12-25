import { NextRequest, NextResponse } from "next/server";
import { revertCorrection } from "@claim/core";
import { getRepository } from "@/server/repository";
import { isPublicDemoMode } from "@/server/runtime-mode";
import { error, noStore, publicDemoWriteBlocked, safeDecodeParam } from "../../../../../_lib";

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string; edgeId: string }> }) {
  if (isPublicDemoMode()) return publicDemoWriteBlocked();
  const raw = await params;
  const id = safeDecodeParam(raw.id);
  const edgeId = safeDecodeParam(raw.edgeId);
  let analysis;
  try {
    analysis = await getRepository().get(id);
  } catch {
    return error("The saved analysis could not be read. Check storage and retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true });
  }
  if (!analysis) return error("Analysis not found.", "NOT_FOUND", 404);
  if (!analysis.edges.some((edge) => edge.id === edgeId)) return error("Edge not found.", "NOT_FOUND", 404);
  try {
    const updated = revertCorrection({ ...analysis, updatedAt: new Date().toISOString() }, edgeId);
    await getRepository().save(updated);
    return NextResponse.json({ analysis: updated }, noStore);
  } catch {
    return error("The correction could not be reverted. The saved record was not changed.", "ACTION_FAILED", 503, { stage: "action", retryable: true });
  }
}
