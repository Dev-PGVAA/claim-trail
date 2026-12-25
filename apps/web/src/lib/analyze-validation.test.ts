import { describe, expect, test } from "bun:test";
import { validateAnalyzeDraft, validateConfirmedClaim } from "./analyze-validation";

describe("analysis draft validation", () => {
  test("returns localized field errors", () => {
    expect(validateAnalyzeDraft("Солнце.", "", "ru").claim).toContain("20 символов");
    expect(validateAnalyzeDraft("The Sun is a star in the Solar System.", "ftp://example.org/a", "en").sourceUrl).toContain("HTTP(S)");
  });

  test("accepts a precise claim and public-looking HTTP URL", () => {
    expect(validateAnalyzeDraft("The Sun is a star in the Solar System.", "https://science.nasa.gov/sun/", "en")).toEqual({});
  });

  test("names confirmation errors separately", () => {
    expect(validateConfirmedClaim("Too short", "en")).toHaveProperty("confirmedClaim");
  });
});
