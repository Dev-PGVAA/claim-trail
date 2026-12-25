import { NextResponse } from "next/server";
import { apiErrorBody, type ApiErrorOptions } from "@/lib/api-contract";
import { getRepository } from "@/server/repository";
import { isBuiltInDemoId, isPublicDemoMode } from "@/server/runtime-mode";

export const noStore = { headers: { "cache-control": "no-store" } };

export function error(message: string, code = "BAD_REQUEST", status = 400, options: Omit<ApiErrorOptions, "code"> = {}) {
  return NextResponse.json(apiErrorBody(message, { code, ...options }), { status, ...noStore });
}

export function unexpectedError(options: { stage?: ApiErrorOptions["stage"]; code?: string; message?: string } = {}) {
  return error(
    options.message ?? "The request could not be completed safely. Try again.",
    options.code ?? "INTERNAL_ERROR",
    500,
    { stage: options.stage ?? "unknown", retryable: true },
  );
}

export function publicDemoWriteBlocked() {
  return error(
    "This public demo instance is read-only: fixed examples can be inspected, while live runs, edits, and deletions are disabled.",
    "PUBLIC_DEMO_READ_ONLY",
    403,
    { stage: "configuration", retryable: false },
  );
}

export async function readAccessibleAnalysis(id: string) {
  if (isPublicDemoMode() && !isBuiltInDemoId(id)) return null;
  return getRepository().get(id);
}

export function safeDecodeParam(value: string) {
  try { return decodeURIComponent(value); } catch { return value; }
}

export function safeFilenamePart(value: string) { return value.replace(/[^a-zA-Z0-9_-]/g, "_"); }
export function idFrom(params: Promise<{ id: string }> | { id: string }) { return Promise.resolve(params).then((value) => safeDecodeParam(value.id)); }
