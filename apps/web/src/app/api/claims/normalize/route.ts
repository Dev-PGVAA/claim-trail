import { NextRequest, NextResponse } from "next/server";
import { decomposeClaim, normalizeClaim, safePublicUrl } from "@claim/core";
import { error, noStore } from "../../_lib";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { claim?: unknown; sourceUrl?: unknown } | null;
  if (!body) return error("Send a valid JSON request.", "INVALID_JSON", 400, { stage: "request", retryable: false });
  if (typeof body.claim !== "string") return error("Provide a plain-text claim.", "INVALID_CLAIM", 422, { stage: "validation", field: "claim" });
  const result = normalizeClaim(body.claim);
  if (!result.ok) return error(result.message, "INVALID_CLAIM", 422, { stage: "validation", field: "claim" });
  if (body.sourceUrl !== undefined && typeof body.sourceUrl !== "string") return error("The source URL must be plain text.", "INVALID_SOURCE_URL", 422, { stage: "validation", field: "sourceUrl" });
  const rawSourceUrl = typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";
  const checkedSourceUrl = rawSourceUrl ? safePublicUrl(rawSourceUrl) : null;
  if (checkedSourceUrl && !checkedSourceUrl.ok) return error(checkedSourceUrl.reason, "INVALID_SOURCE_URL", 422, { stage: "validation", field: "sourceUrl" });
  return NextResponse.json({ originalInput: body.claim.trim(), normalizedClaim: result.value, atomicClaims: decomposeClaim(result.value), warnings: result.warnings }, noStore);
}
