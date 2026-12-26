import { NextRequest } from "next/server";
import { decomposeClaim, normalizeClaim, safePublicUrl } from "@claim/core";
import { getRepository } from "@/server/repository";
import { runLiveAnalysis, type LiveProgressEvent } from "@/server/pipeline";
import { isPublicDemoMode } from "@/server/runtime-mode";
import { error, publicDemoWriteBlocked } from "../../_lib";

export const dynamic = "force-dynamic";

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

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch { /* stream closed by client */ }
      };

      try {
        const analysis = await runLiveAnalysis(
          original.value,
          confirmed.value,
          locale,
          [],
          atomicClaims,
          checkedSourceUrl?.ok ? checkedSourceUrl.url.toString() : null,
          searchQuery,
          {
            latestVersionsForUrls: (urls) => repository.latestSourceVersionsByUrls(urls).catch(() => []),
            onProgress: (event: LiveProgressEvent) => send({ event: "progress", data: event }),
          },
        );
        try {
          await repository.save(analysis);
        } catch {
          send({
            event: "error",
            error: {
              code: "PERSISTENCE_UNAVAILABLE",
              message: "The analysis finished but could not be saved. Check storage and retry; no saved record was created.",
              stage: "persistence",
              retryable: true,
            },
          });
          controller.close();
          return;
        }
        send({ event: "complete", analysis });
      } catch {
        send({
          event: "error",
          error: {
            code: "ANALYSIS_FAILED",
            message: "The evidence run could not be completed safely. Retry or open an offline demo.",
            stage: "unknown",
            retryable: true,
          },
        });
      } finally {
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
