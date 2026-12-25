import { NextRequest, NextResponse } from "next/server";
import { error, idFrom, noStore, readAccessibleAnalysis } from "../../../_lib";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const analysis = await readAccessibleAnalysis(await idFrom(params));
    return analysis ? NextResponse.json({ nodes: analysis.nodes, edges: analysis.edges, fragments: analysis.fragments, sources: analysis.sources, evidenceSummary: analysis.evidenceSummary }, noStore) : error("Analysis not found.", "NOT_FOUND", 404, { stage: "persistence" });
  } catch { return error("The saved analysis could not be read. Check storage and retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true }); }
}
