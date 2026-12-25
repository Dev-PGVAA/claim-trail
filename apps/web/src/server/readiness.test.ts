import { afterEach, describe, expect, test } from "bun:test";
import { getReadinessSnapshot } from "./readiness";
import { shouldAllowFakeIpDns } from "./runtime-mode";

const original = {
  database: process.env.DATABASE_URL,
  searchProvider: process.env.SEARCH_PROVIDER,
  searxngUrl: process.env.SEARXNG_URL,
  tavily: process.env.TAVILY_API_KEY,
  groq: process.env.GROQ_API_KEY,
  publicDemo: process.env.PUBLIC_DEMO_MODE,
  allowFakeIp: process.env.ALLOW_FAKE_IP_DNS,
  blockFakeIp: process.env.BLOCK_FAKE_IP_DNS,
};

afterEach(() => {
  const restore = (key: string, val: string | undefined) => { if (val === undefined) delete process.env[key]; else process.env[key] = val; };
  restore("DATABASE_URL", original.database);
  restore("SEARCH_PROVIDER", original.searchProvider);
  restore("SEARXNG_URL", original.searxngUrl);
  restore("TAVILY_API_KEY", original.tavily);
  restore("GROQ_API_KEY", original.groq);
  restore("PUBLIC_DEMO_MODE", original.publicDemo);
  restore("ALLOW_FAKE_IP_DNS", original.allowFakeIp);
  restore("BLOCK_FAKE_IP_DNS", original.blockFakeIp);
});

describe("readiness snapshot & public demo / opt-in policies (D2 & D5)", () => {
  test("does NOT silently activate Tavily when TAVILY_API_KEY is present without SEARCH_PROVIDER=tavily", () => {
    delete process.env.SEARCH_PROVIDER;
    delete process.env.SEARXNG_URL;
    delete process.env.PUBLIC_DEMO_MODE;
    process.env.DATABASE_URL = "postgresql://user:secret@localhost:5432/claim";
    process.env.TAVILY_API_KEY = "tavily-secret";
    process.env.GROQ_API_KEY = "groq-secret";
    const snapshot = getReadinessSnapshot(15);
    expect(snapshot).toMatchObject({
      publicDemoMode: false,
      fixtures: { ready: true, count: 15 },
      storage: { ready: true, mode: "postgres" },
      search: { ready: false, provider: null, tavilyInactive: true },
      model: { ready: true },
    });
    expect(JSON.stringify(snapshot)).not.toContain("secret");
  });

  test("activates Tavily only when SEARCH_PROVIDER=tavily is explicitly set", () => {
    process.env.SEARCH_PROVIDER = "tavily";
    process.env.TAVILY_API_KEY = "tavily-secret";
    const snapshot = getReadinessSnapshot(15);
    expect(snapshot.search).toMatchObject({ ready: true, provider: "tavily", tavilyInactive: false });
  });

  test("prefers local SearXNG when configured", () => {
    process.env.SEARCH_PROVIDER = "searxng";
    process.env.SEARXNG_URL = "http://127.0.0.1:8888";
    const snapshot = getReadinessSnapshot(15);
    expect(snapshot.search).toMatchObject({ ready: true, provider: "searxng" });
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

  test("public demo mode disables providers, forces memory fixtures, and blocks Fake-IP DNS", () => {
    process.env.PUBLIC_DEMO_MODE = "true";
    process.env.ALLOW_FAKE_IP_DNS = "true";
    process.env.GROQ_API_KEY = "groq-secret";
    process.env.SEARXNG_URL = "http://127.0.0.1:8888";
    const snapshot = getReadinessSnapshot(15);
    expect(snapshot).toMatchObject({
      publicDemoMode: true,
      storage: { ready: true, mode: "memory" },
      search: { ready: false, provider: null },
      model: { ready: false, provider: null },
    });
    expect(shouldAllowFakeIpDns()).toBe(false);
  });
});
