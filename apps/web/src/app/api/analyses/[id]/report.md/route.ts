import { NextRequest, NextResponse } from "next/server";
import { toMarkdownReport } from "@claim/core";
import { getRepository } from "@/server/repository";
import { error, idFrom, safeFilenamePart } from "../../../_lib";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const analysis = await getRepository().get(await idFrom(params));
    if (!analysis) return error("Analysis not found.", "NOT_FOUND", 404, { stage: "persistence" });
    return new NextResponse(toMarkdownReport(analysis), { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="analysis-${safeFilenamePart(analysis.id)}.md"`, "cache-control": "no-store" } });
  } catch { return error("The saved analysis could not be read. Check storage and retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true }); }
}
