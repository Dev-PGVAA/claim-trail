import { NextResponse } from "next/server";
import { apiErrorBody, type ApiErrorOptions } from "@/lib/api-contract";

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
export function safeDecodeParam(value: string) {
  try { return decodeURIComponent(value); } catch { return value; }
}
export function safeFilenamePart(value: string) { return value.replace(/[^a-zA-Z0-9_-]/g, "_"); }
export function idFrom(params: Promise<{ id: string }> | { id: string }) { return Promise.resolve(params).then((value) => safeDecodeParam(value.id)); }
