import { NextResponse } from "next/server";
import { toReproducibleSnapshot } from "@claim/core";
import { error, idFrom, noStore, readAccessibleAnalysis, safeFilenamePart } from "../../../_lib";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const analysis = await readAccessibleAnalysis(await idFrom(params));
    if (!analysis) return error("Analysis not found.", "NOT_FOUND", 404, { stage: "persistence" });
    return NextResponse.json(toReproducibleSnapshot(analysis), { ...noStore, headers: { ...noStore.headers, "content-disposition": `attachment; filename="claim-trail-${safeFilenamePart(analysis.id)}-snapshot.json"` } });
  } catch { return error("The saved analysis could not be read. Check storage and retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true }); }
}
