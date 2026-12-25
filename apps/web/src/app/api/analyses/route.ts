import { NextRequest, NextResponse } from "next/server";
import { decomposeClaim, normalizeClaim, safePublicUrl } from "@claim/core";
import { getRepository } from "@/server/repository";
import { runLiveAnalysis } from "@/server/pipeline";
import { isPublicDemoMode } from "@/server/runtime-mode";
import { error, noStore, publicDemoWriteBlocked, unexpectedError } from "../_lib";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? 30);
  const offset = Number(searchParams.get("offset") ?? 0);
  try {
    const page = await getRepository().listSummaries({
      limit: Number.isFinite(limit) ? limit : 30,
      offset: Number.isFinite(offset) ? offset : 0,
      demosOnly: isPublicDemoMode(),
    });
    return NextResponse.json({ analyses: page.items, total: page.total, limit: page.limit, offset: page.offset }, noStore);
  } catch {
    return error("Saved history is temporarily unavailable. Check storage and retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true });
  }
}

export async function POST(request: NextRequest) {
  if (isPublicDemoMode()) return publicDemoWriteBlocked();
  const body = await request.json().catch(() => null) as {
    originalInput?: unknown;
    confirmedClaim?: unknown;
    locale?: unknown;
    atomicClaims?: unknown;
    sourceUrl?: unknown;
    searchQuery?: unknown;
  } | null;
  if (!body) return error("Send a valid JSON request.", "INVALID_JSON", 400, { stage: "request" });
  if (typeof body.originalInput !== "string") return error("Original input is required.", "INVALID_CLAIM", 422, { stage: "validation", field: "claim" });
  if (typeof body.confirmedClaim !== "string") return error("Confirmed claim is required.", "INVALID_CLAIM", 422, { stage: "validation", field: "confirmedClaim" });
  const original = normalizeClaim(body.originalInput);
  const confirmed = normalizeClaim(body.confirmedClaim);
  if (!original.ok) return error(original.message, "INVALID_CLAIM", 422, { stage: "validation", field: "claim" });
  if (!confirmed.ok) return error(confirmed.message, "INVALID_CLAIM", 422, { stage: "validation", field: "confirmedClaim" });
  if (body.sourceUrl !== undefined && typeof body.sourceUrl !== "string") return error("The source URL must be plain text.", "INVALID_SOURCE_URL", 422, { stage: "validation", field: "sourceUrl" });
  if (body.searchQuery !== undefined && body.searchQuery !== null && typeof body.searchQuery !== "string") return error("The search query must be plain text.", "INVALID_SEARCH_QUERY", 422, { stage: "validation" });
  const rawSourceUrl = typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";
  const checkedSourceUrl = rawSourceUrl ? safePublicUrl(rawSourceUrl) : null;
  if (checkedSourceUrl && !checkedSourceUrl.ok) return error(checkedSourceUrl.reason, "INVALID_SOURCE_URL", 422, { stage: "validation", field: "sourceUrl" });
  const locale = body.locale === "ru" ? "ru" : "en";
  const atomicClaims = Array.isArray(body.atomicClaims) ? body.atomicClaims.filter((value): value is string => typeof value === "string").slice(0, 4) : decomposeClaim(original.value);
  const searchQuery = typeof body.searchQuery === "string" ? body.searchQuery.trim().slice(0, 500) || null : null;

  const repository = getRepository();
  let analysis;
  try {
    analysis = await runLiveAnalysis(
      original.value,
      confirmed.value,
      locale,
      [],
      atomicClaims,
      checkedSourceUrl?.ok ? checkedSourceUrl.url.toString() : null,
      searchQuery,
      {
        latestVersionsForUrls: (urls) => repository.latestSourceVersionsByUrls(urls).catch(() => []),
      },
    );
  } catch {
    return unexpectedError({ stage: "unknown", code: "ANALYSIS_FAILED", message: "The evidence run could not be completed safely. Retry or open an offline demo." });
  }
  try {
    await repository.save(analysis);
  } catch {
    return error("The analysis finished but could not be saved. Check storage and retry; no saved record was created.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true });
  }
  return NextResponse.json({ analysis }, { status: 201, ...noStore });
}
