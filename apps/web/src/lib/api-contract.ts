export type ApiErrorStage = "request" | "validation" | "configuration" | "search" | "fetch" | "classify" | "evidence" | "persistence" | "action" | "unknown";
export type ApiErrorField = "claim" | "sourceUrl" | "confirmedClaim";

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    stage: ApiErrorStage;
    retryable: boolean;
    field?: ApiErrorField;
    details?: Record<string, unknown>;
  };
};

export type ApiErrorOptions = {
  code?: string;
  stage?: ApiErrorStage;
  retryable?: boolean;
  field?: ApiErrorField;
  details?: Record<string, unknown>;
};

export function apiErrorBody(message: string, options: ApiErrorOptions = {}): ApiErrorBody {
  return {
    error: {
      code: options.code ?? "BAD_REQUEST",
      message,
      stage: options.stage ?? "request",
      retryable: options.retryable ?? false,
      ...(options.field ? { field: options.field } : {}),
      ...(options.details ? { details: options.details } : {}),
    },
  };
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== "object") return false;
  const error = (value as { error?: unknown }).error;
  if (!error || typeof error !== "object") return false;
  const candidate = error as Record<string, unknown>;
  return typeof candidate.code === "string"
    && typeof candidate.message === "string"
    && typeof candidate.stage === "string"
    && typeof candidate.retryable === "boolean";
}

export class RequestError extends Error {
  readonly code: string;
  readonly stage: ApiErrorStage;
  readonly retryable: boolean;
  readonly field?: ApiErrorField;

  constructor(error: ApiErrorBody["error"]) {
    super(error.message);
    this.name = "RequestError";
    this.code = error.code;
    this.stage = error.stage;
    this.retryable = error.retryable;
    this.field = error.field;
  }
}
