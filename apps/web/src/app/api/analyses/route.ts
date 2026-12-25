import { NextRequest, NextResponse } from "next/server";
import { decomposeClaim, normalizeClaim, safePublicUrl } from "@claim/core";
import { getRepository } from "@/server/repository";
import { runLiveAnalysis } from "@/server/pipeline";
import { error, noStore, unexpectedError } from "../_lib";

export async function GET() {
  try { return NextResponse.json({ analyses: await getRepository().list() }, noStore); }
  catch { return error("Saved history is temporarily unavailable. Check storage and retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true }); }
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { originalInput?: unknown; confirmedClaim?: unknown; locale?: unknown; atomicClaims?: unknown; sourceUrl?: unknown } | null;
  if (!body) return error("Send a valid JSON request.", "INVALID_JSON", 400, { stage: "request" });
  if (typeof body.originalInput !== "string") return error("Original input is required.", "INVALID_CLAIM", 422, { stage: "validation", field: "claim" });
  if (typeof body.confirmedClaim !== "string") return error("Confirmed claim is required.", "INVALID_CLAIM", 422, { stage: "validation", field: "confirmedClaim" });
  const original = normalizeClaim(body.originalInput); const confirmed = normalizeClaim(body.confirmedClaim);
  if (!original.ok) return error(original.message, "INVALID_CLAIM", 422, { stage: "validation", field: "claim" });
  if (!confirmed.ok) return error(confirmed.message, "INVALID_CLAIM", 422, { stage: "validation", field: "confirmedClaim" });
  if (body.sourceUrl !== undefined && typeof body.sourceUrl !== "string") return error("The source URL must be plain text.", "INVALID_SOURCE_URL", 422, { stage: "validation", field: "sourceUrl" });
  const rawSourceUrl = typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";
  const checkedSourceUrl = rawSourceUrl ? safePublicUrl(rawSourceUrl) : null;
  if (checkedSourceUrl && !checkedSourceUrl.ok) return error(checkedSourceUrl.reason, "INVALID_SOURCE_URL", 422, { stage: "validation", field: "sourceUrl" });
  const locale = body.locale === "ru" ? "ru" : "en";
  const atomicClaims = Array.isArray(body.atomicClaims) ? body.atomicClaims.filter((value): value is string => typeof value === "string").slice(0, 4) : decomposeClaim(original.value);
  const repository = getRepository();
  let history;
  try { history = await repository.list(); }
  catch { return error("Saved history is temporarily unavailable. Check storage and retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true }); }
  let analysis;
  try { analysis = await runLiveAnalysis(original.value, confirmed.value, locale, history, atomicClaims, checkedSourceUrl?.ok ? checkedSourceUrl.url.toString() : null); }
  catch { return unexpectedError({ stage: "unknown", code: "ANALYSIS_FAILED", message: "The evidence run could not be completed safely. Retry or open an offline demo." }); }
  try { await repository.save(analysis); }
  catch { return error("The analysis finished but could not be saved. Check storage and retry; no saved record was created.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true }); }
  return NextResponse.json({ analysis }, { status: 201, ...noStore });
}
