#!/usr/bin/env bun
/**
 * Captures clean 1600x1040 JPEG screenshots of Claim Trail in PUBLIC_DEMO_MODE=true
 * into assets/screenshots/ (zero external dependencies: uses local Chrome/Chromium CDP,
 * with optional Playwright fallback).
 *
 * Usage:
 *   bun run screenshots
 *   CHROME_PATH="/path/to/chrome" bun run screenshots
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");
const OUT_DIR = path.join(ROOT, "assets", "screenshots");
const VIEWPORT = { width: 1600, height: 1040 };

mkdirSync(OUT_DIR, { recursive: true });

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function findPlaywrightCachedChrome() {
  const roots = [
    path.join(os.homedir(), "Library", "Caches", "ms-playwright"),
    path.join(os.homedir(), ".cache", "ms-playwright"),
  ];
  for (const base of roots) {
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base).sort().reverse()) {
      if (!entry.startsWith("chromium")) continue;
      const candidates = [
        path.join(base, entry, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
        path.join(base, entry, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
        path.join(base, entry, "chrome-linux", "chrome"),
      ];
      for (const candidate of candidates) {
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Arc.app/Contents/MacOS/Arc",
    findPlaywrightCachedChrome(),
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

async function waitForHttp(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch {
      // retry until ready
    }
    await Bun.sleep(300);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();

    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        const callbacks = [...this.listeners.get(msg.method)];
        this.listeners.delete(msg.method);
        for (const fn of callbacks) fn(msg.params);
      }
    });
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", (err) => reject(new Error(`CDP WebSocket error: ${err.message ?? err}`)), {
        once: true,
      });
    });
    return new CDPClient(ws);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  waitForEvent(method, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for CDP event ${method}`)), timeoutMs);
      const list = this.listeners.get(method) ?? [];
      list.push((params) => {
        clearTimeout(timer);
        resolve(params);
      });
      this.listeners.set(method, list);
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || "Runtime.evaluate exception");
    }
    return res.result?.value;
  }

  close() {
    this.ws.close();
  }
}

const SHOTS = [
  { name: "overview-en.jpg", url: "/", lang: "en" },
  { name: "overview-ru.jpg", url: "/", lang: "ru" },
  { name: "route-map.jpg", url: "/analyses/demo:bridge-opening-what-if", lang: "en" },
  {
    name: "what-if.jpg",
    url: "/analyses/demo:bridge-opening-what-if",
    lang: "en",
    clickPatterns: ["Test without this source", "Without this source"],
  },
  {
    name: "snapshot-reader.jpg",
    url: "/analyses/demo:everest-height",
    lang: "en",
    clickPatterns: ["View in snapshot"],
  },
  { name: "evaluation.jpg", url: "/evaluation", lang: "en" },
];

const browserPath = findBrowserExecutable();
if (!browserPath) {
  console.error(
    "No Chromium-based browser found (Chrome, Brave, Edge, Arc, or Chromium).\n" +
      "Install Google Chrome or pass CHROME_PATH=\"/path/to/chrome\" bun run screenshots."
  );
  process.exit(1);
}

const appPort = Number(process.env.SCREENSHOT_PORT ?? (await getFreePort()));
const cdpPort = await getFreePort();
const baseUrl = `http://127.0.0.1:${appPort}`;
const userDataDir = mkdtempSync(path.join(os.tmpdir(), "claim-trail-shots-"));

let serverLogs = "";
const server = spawn("bun", ["--cwd", "apps/web", "dev", "--port", String(appPort), "--hostname", "127.0.0.1"], {
  cwd: ROOT,
  env: { ...process.env, PUBLIC_DEMO_MODE: "true", NEXT_TELEMETRY_DISABLED: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", (d) => (serverLogs += String(d)));
server.stderr.on("data", (d) => (serverLogs += String(d)));

let chrome = null;
let cdp = null;

try {
  console.log(`Starting Claim Trail in PUBLIC_DEMO_MODE=true on ${baseUrl}...`);
  await waitForHttp(`${baseUrl}/api/readiness`, 60000);

  console.log(`Launching headless browser: ${path.basename(browserPath)}`);
  chrome = spawn(
    browserPath,
    [
      "--headless=new",
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--hide-scrollbars",
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  const targetsRes = await waitForHttp(`http://127.0.0.1:${cdpPort}/json/list`, 20000);
  const targets = await targetsRes.json();
  const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
  if (!pageTarget) {
    throw new Error("Could not find a debuggable browser page target.");
  }

  cdp = await CDPClient.connect(pageTarget.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Network.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    deviceScaleFactor: 1,
    mobile: false,
  });

  for (const shot of SHOTS) {
    await cdp.send("Network.setCookie", {
      name: "claim-trail-language",
      value: shot.lang,
      domain: "127.0.0.1",
      path: "/",
      url: baseUrl,
    });

    const loaded = cdp.waitForEvent("Page.loadEventFired", 45000);
    await cdp.send("Page.navigate", { url: `${baseUrl}${shot.url}` });
    await loaded;

    // Wait for web fonts, Next.js hydration, and hide dev indicator badges.
    await cdp.eval(`(async () => {
      await document.fonts.ready;
      const style = document.createElement("style");
      style.textContent = "nextjs-portal, [data-nextjs-toast], #__next-build-indicator { display: none !important; }";
      document.head.appendChild(style);
      const start = Date.now();
      while (Date.now() - start < 8000) {
        const text = document.body?.innerText || "";
        if (text.trim().length > 80 && !text.includes("Loading evidence workspace")) break;
        await new Promise((r) => setTimeout(r, 150));
      }
      await new Promise((r) => setTimeout(r, 400));
    })()`);

    if (shot.clickPatterns?.length) {
      const patternsJson = JSON.stringify(shot.clickPatterns);
      const clicked = await cdp.eval(`(async () => {
        const patterns = ${patternsJson};
        const buttons = Array.from(document.querySelectorAll("button"));
        const target = buttons.find((b) => {
          const label = (b.innerText || b.getAttribute("aria-label") || "").trim();
          return patterns.some((p) => label.toLowerCase().includes(p.toLowerCase()));
        });
        if (!target) return null;
        target.click();
        await new Promise((r) => setTimeout(r, 450));
        return (target.innerText || "").trim();
      })()`);
      if (!clicked) {
        console.warn(`Warning: button not found for ${shot.name} (${shot.clickPatterns.join(" / ")})`);
      }
    }

    const { data } = await cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 90,
      fromSurface: true,
    });

    const outPath = path.join(OUT_DIR, shot.name);
    writeFileSync(outPath, Buffer.from(data, "base64"));
    console.log(`Saved ${path.relative(ROOT, outPath)}`);
  }

  console.log("\nAll 6 screenshots captured in assets/screenshots/.");
} catch (err) {
  console.error("Screenshot capture failed:", err instanceof Error ? err.message : err);
  if (serverLogs.trim()) {
    console.error("\n--- Next.js server output ---\n" + serverLogs.slice(-1500));
  }
  process.exitCode = 1;
} finally {
  cdp?.close();
  chrome?.kill("SIGTERM");
  server.kill("SIGTERM");
  rmSync(userDataDir, { recursive: true, force: true });
}
