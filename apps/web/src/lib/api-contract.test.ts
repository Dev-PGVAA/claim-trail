import { describe, expect, test } from "bun:test";
import { apiErrorBody, isApiErrorBody, RequestError } from "./api-contract";

describe("API error contract", () => {
  test("keeps stage, field, and retryability explicit", () => {
    const body = apiErrorBody("Claim is too short.", { code: "INVALID_CLAIM", stage: "validation", field: "claim", retryable: false });
    expect(body).toEqual({ error: { code: "INVALID_CLAIM", message: "Claim is too short.", stage: "validation", retryable: false, field: "claim" } });
    expect(isApiErrorBody(body)).toBe(true);
    expect(new RequestError(body.error)).toMatchObject({ code: "INVALID_CLAIM", stage: "validation", field: "claim", retryable: false });
  });

  test("rejects legacy errors that omit recovery semantics", () => {
    expect(isApiErrorBody({ error: { code: "BAD_REQUEST", message: "No stage" } })).toBe(false);
  });
});
