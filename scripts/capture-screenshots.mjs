#!/usr/bin/env bun
/**
 * Captures clean, production-like 1600x1040 JPEG screenshots of Claim Trail
 * against PUBLIC_DEMO_MODE=true into assets/screenshots/ (matching vault-net).
 *
 * Run on macOS/Linux with Playwright installed:
 *   bun run screenshots
 * (or: npx playwright install chromium && bun scripts/capture-screenshots.mjs)
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const OUT_DIR = path.join(ROOT, "assets", "screenshots");
const PORT = Number(process.env.SCREENSHOT_PORT ?? 3099);
const BASE_URL = `http://127.0.0.1:${PORT}`;

mkdirSync(OUT_DIR, { recursive: true });

let playwright;
try {
  playwright = await import("playwright");
} catch {
  console.error(
    "Playwright is required to capture screenshots.\n" +
      "Run on your machine: bunx playwright install chromium && bun add -d playwright"
  );
  process.exit(1);
}

const server = spawn("bun", ["--cwd", "apps/web", "dev", "--port", String(PORT), "--hostname", "127.0.0.1"], {
  cwd: ROOT,
  env: { ...process.env, PUBLIC_DEMO_MODE: "true", NEXT_TELEMETRY_DISABLED: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});

async function waitForServer(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/api/readiness`);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

try {
  await waitForServer(BASE_URL);
  const browser = await playwright.chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1600, height: 1040 }, deviceScaleFactor: 1 });
  const page = await context.newPage();

  const setLang = async (lang) => {
    await context.addCookies([{ name: "claim-trail-language", value: lang, url: BASE_URL }]);
  };

  const hideDevBadge = async () => {
    await page.addStyleTag({ content: "nextjs-portal, [data-nextjs-toast] { display: none !important; }" });
  };

  const shot = async (name, url, lang = "en", afterLoad) => {
    await setLang(lang);
    await page.goto(`${BASE_URL}${url}`, { waitUntil: "networkidle" });
    await hideDevBadge();
    if (afterLoad) await afterLoad();
    await page.waitForTimeout(250);
    const outPath = path.join(OUT_DIR, name);
    await page.screenshot({ path: outPath, type: "jpeg", quality: 90 });
    console.log(`Saved ${path.relative(ROOT, outPath)}`);
  };

  await shot("overview-en.jpg", "/", "en");
  await shot("overview-ru.jpg", "/", "ru");
  await shot("route-map.jpg", "/analyses/demo:bridge-opening-what-if", "en");
  await shot("what-if.jpg", "/analyses/demo:bridge-opening-what-if", "en", async () => {
    const btn = page.getByRole("button", { name: /without this source/i }).first();
    if (await btn.isVisible()) await btn.click();
  });
  await shot("snapshot-reader.jpg", "/analyses/demo:everest-height", "en", async () => {
    const btn = page.getByRole("button", { name: /show in snapshot/i }).first();
    if (await btn.isVisible()) await btn.click();
  });
  await shot("evaluation.jpg", "/evaluation", "en");

  await browser.close();
  console.log("\nAll 6 screenshots captured to assets/screenshots/.");
} finally {
  server.kill("SIGTERM");
}
