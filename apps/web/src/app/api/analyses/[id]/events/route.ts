import { NextRequest, NextResponse } from "next/server";
import { getRepository } from "@/server/repository";
import { error, idFrom, noStore } from "../../../_lib";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const analysis = await getRepository().get(await idFrom(params));
    return analysis ? NextResponse.json({ status: analysis.status, events: analysis.events, errors: analysis.errors }, noStore) : error("Analysis not found.", "NOT_FOUND", 404, { stage: "persistence" });
  } catch { return error("The saved analysis could not be read. Check storage and retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true }); }
}
