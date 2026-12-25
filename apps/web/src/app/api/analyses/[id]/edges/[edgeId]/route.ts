import { NextRequest, NextResponse } from "next/server";
import { applyCorrection, canManuallyCorrectEdge, evidenceRelations, relationTypeSchema } from "@claim/core";
import { getRepository } from "@/server/repository";
import { isPublicDemoMode } from "@/server/runtime-mode";
import { error, noStore, publicDemoWriteBlocked, safeDecodeParam } from "../../../../_lib";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string; edgeId: string }> }) {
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
  const body = await request.json().catch(() => null) as { relationType?: unknown; note?: unknown } | null;
  const relation = relationTypeSchema.safeParse(body?.relationType);
  if (!relation.success || !evidenceRelations.includes(relation.data)) return error("Choose a valid relation type.", "INVALID_RELATION", 422, { stage: "validation" });
  const targetEdge = analysis.edges.find((edge) => edge.id === edgeId);
  if (!targetEdge) return error("Edge not found.", "NOT_FOUND", 404);
  const permission = canManuallyCorrectEdge(analysis, targetEdge, relation.data);
  if (!permission.allowed) {
    return error(permission.reason ?? "Only claim-evidence relations can be manually corrected.", "INVALID_RELATION", 422, { stage: "validation" });
  }
  try {
    const updated = applyCorrection({ ...analysis, updatedAt: new Date().toISOString() }, edgeId, relation.data, typeof body?.note === "string" ? body.note.slice(0, 500) : undefined);
    await getRepository().save(updated);
    return NextResponse.json({ analysis: updated }, noStore);
  } catch {
    return error("The correction could not be saved. Retry without changing the current record.", "ACTION_FAILED", 503, { stage: "action", retryable: true });
  }
}
