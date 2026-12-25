import { NextRequest, NextResponse } from "next/server";
import { loadDemoCase } from "@claim/fixtures";
import { getRepository } from "@/server/repository";
import { error, idFrom, noStore } from "../../../_lib";
import { prepareFixtureAnalysis } from "@/server/provenance";

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let analysis;
  try { analysis = loadDemoCase(await idFrom(params)); }
  catch { return error("Demo case not found.", "NOT_FOUND", 404, { stage: "request" }); }
  try { const repository = getRepository(); const prepared = prepareFixtureAnalysis(analysis, await repository.list()); await repository.save(prepared); return NextResponse.json({ analysis: prepared }, noStore); }
  catch { return error("The local analysis store is unavailable. Check DATABASE_URL and database readiness, then retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true }); }
}
