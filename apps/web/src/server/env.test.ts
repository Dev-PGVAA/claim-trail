import { describe, expect, test } from "bun:test";
import { parseDotEnv } from "./env";

describe("monorepo .env.local parser", () => {
  test("parses standard, quoted, and exported keys while ignoring comments and blanks", () => {
    const parsed = parseDotEnv(`
      # comment
      SEARCH_PROVIDER=searxng
      GROQ_MODEL="openai/gpt-oss-20b"
      export SEARXNG_URL='http://127.0.0.1:8888'
      EMPTY_VAL=
    `);
    expect(parsed).toEqual({
      SEARCH_PROVIDER: "searxng",
      GROQ_MODEL: "openai/gpt-oss-20b",
      SEARXNG_URL: "http://127.0.0.1:8888",
      EMPTY_VAL: "",
    });
  });
});
