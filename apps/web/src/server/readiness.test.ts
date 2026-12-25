import { afterEach, describe, expect, test } from "bun:test";
import { getReadinessSnapshot } from "./readiness";

const original = {
  database: process.env.DATABASE_URL,
  searchProvider: process.env.SEARCH_PROVIDER,
  searxngUrl: process.env.SEARXNG_URL,
  tavily: process.env.TAVILY_API_KEY,
  groq: process.env.GROQ_API_KEY,
};

afterEach(() => {
  if (original.database === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = original.database;
  if (original.searchProvider === undefined) delete process.env.SEARCH_PROVIDER; else process.env.SEARCH_PROVIDER = original.searchProvider;
  if (original.searxngUrl === undefined) delete process.env.SEARXNG_URL; else process.env.SEARXNG_URL = original.searxngUrl;
  if (original.tavily === undefined) delete process.env.TAVILY_API_KEY; else process.env.TAVILY_API_KEY = original.tavily;
  if (original.groq === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = original.groq;
});

describe("readiness snapshot", () => {
  test("reports capabilities without returning credentials", () => {
    delete process.env.SEARCH_PROVIDER;
    delete process.env.SEARXNG_URL;
    process.env.DATABASE_URL = "postgresql://user:secret@localhost:5432/claim";
    process.env.TAVILY_API_KEY = "tavily-secret";
    process.env.GROQ_API_KEY = "groq-secret";
    const snapshot = getReadinessSnapshot(15);
    expect(snapshot).toMatchObject({ fixtures: { ready: true, count: 15 }, storage: { ready: true, mode: "postgres" }, search: { ready: true, provider: "tavily" }, model: { ready: true } });
    expect(JSON.stringify(snapshot)).not.toContain("secret");
  });

  test("prefers local SearXNG when configured", () => {
    process.env.SEARCH_PROVIDER = "searxng";
    process.env.SEARXNG_URL = "http://127.0.0.1:8888";
    const snapshot = getReadinessSnapshot(15);
    expect(snapshot.search).toEqual({ ready: true, provider: "searxng" });
  });

  test("treats blank environment variables as unconfigured", () => {
    process.env.DATABASE_URL = "   ";
    process.env.SEARCH_PROVIDER = "";
    process.env.SEARXNG_URL = "  ";
    process.env.TAVILY_API_KEY = "";
    process.env.GROQ_API_KEY = "  ";
    const snapshot = getReadinessSnapshot(15);
    expect(snapshot).toMatchObject({ storage: { ready: true, mode: "memory" }, search: { ready: false, provider: null }, model: { ready: false, provider: null } });
  });
});
