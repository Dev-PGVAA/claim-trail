import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { locateFragment, safePublicUrl } from "../../core/src";
import { accessBarrierProblem, extractReadableText } from "../../../apps/web/src/server/fetcher";
import { corpus } from "./protocol";
import type { Snapshot } from "./types";

const directory = process.argv[2];
if (!directory) throw new Error("Usage: bun run capture.ts <new local snapshot directory>");
await mkdir(directory, { mode: 0o700 });
const requested = [...new Set(corpus.cases.flatMap((entry) => entry.sources))];
const startedAt = new Date().toISOString();
const maxBytes = 1_000_000;
const timeoutMs = 8_000;
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

async function capture(requestedUrl: string): Promise<Snapshot> {
  const start = performance.now();
  const base = { requestedUrl, fetchedAt: new Date().toISOString() };
  let target = requestedUrl;
  let status: number | null = null;
  let responseType: string | null = null;
  const result = (outcome: string, extra: Partial<Snapshot> = {}): Snapshot => ({
    ...base, finalUrl: target, outcome, status, responseType,
    elapsedMs: Math.round(performance.now() - start), ...extra,
  });
  const signal = AbortSignal.timeout(timeoutMs);
  const originalHost = new URL(requestedUrl).hostname.replace(/^www\./i, "");
  try {
    for (let redirect = 0; redirect <= 3; redirect++) {
      const checked = safePublicUrl(target);
      if (!checked.ok || checked.url.port || checked.url.hostname.replace(/^www\./i, "") !== originalHost) {
        return result("redirect_or_url_policy");
      }
      const response = await fetch(checked.url, {
        redirect: "manual", signal,
        headers: { accept: "text/html,application/xhtml+xml" },
      });
      status = response.status;
      responseType = response.headers.get("content-type");
      if ([301, 302, 303, 307, 308].includes(status)) {
        await response.body?.cancel();
        const location = response.headers.get("location");
        if (!location || redirect === 3) return result("redirect_or_url_policy");
        target = new URL(location, checked.url).href;
        continue;
      }
      if (!response.ok || !response.body || !/text\/html|application\/xhtml\+xml/i.test(responseType ?? "")) {
        await response.body?.cancel();
        return result(response.ok ? "non_html" : `http_${status}`);
      }

      const reader = response.body.getReader();
      const charset = responseType?.match(/charset\s*=\s*["']?([^;\s"']+)/i)?.[1];
      let decoder: TextDecoder;
      try { decoder = new TextDecoder(charset); } catch { decoder = new TextDecoder(); }
      let html = "";
      let bytes = 0;
      try {
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          bytes += chunk.value.byteLength;
          if (bytes > maxBytes) {
            await reader.cancel();
            return result("size_limit");
          }
          html += decoder.decode(chunk.value, { stream: true });
        }
        html += decoder.decode();
      } finally {
        reader.releaseLock();
      }

      const text = extractReadableText(html);
      if (accessBarrierProblem(text)) return result("access_barrier");
      if (/"isAccessibleForFree"\s*:\s*(?:false|"false")/i.test(html) ||
          /subscribe to continue reading|already a subscriber\?\s*(?:log|sign) in/i.test(text.slice(0, 20_000))) {
        return result("suspected_paywall");
      }
      if (text.length < 180) return result("short_text", { textLength: text.length });
      const sha256 = digest(text);
      await Bun.write(join(directory, `${sha256}.txt`), text);
      return result("readable_html", { sha256, textLength: text.length });
    }
  } catch (error) {
    return result(signal.aborted ? "timeout" : "transport_error", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return result("redirect_or_url_policy");
}

const snapshots = new Map<string, Snapshot>();
const pending = requested.slice();
await Promise.all(Array.from({ length: 5 }, async () => {
  for (;;) {
    const url = pending.shift();
    if (!url) return;
    snapshots.set(url, await capture(url));
  }
}));
const ordered = requested.map((url) => snapshots.get(url)!);
const anchorMatches: Record<string, string[]> = {};
for (const entry of corpus.cases) {
  if (!entry.anchor) continue;
  const matchingUrls: string[] = [];
  for (const url of entry.sources) {
    const snapshot = snapshots.get(url);
    if (!snapshot?.sha256) continue;
    const text = await Bun.file(join(directory, `${snapshot.sha256}.txt`)).text();
    if (locateFragment(text, entry.anchor)) matchingUrls.push(url);
  }
  anchorMatches[entry.id] = matchingUrls;
}
const index = {
  corpusVersion: corpus.version,
  corpusSha256: digest(JSON.stringify(corpus)),
  startedAt,
  completedAt: new Date().toISOString(),
  snapshots: ordered,
  anchorMatches,
};
await writeFile(join(directory, "snapshots.json"), JSON.stringify(index, null, 2) + "\n", { mode: 0o600 });
const counts: Record<string, number> = {};
for (const { outcome } of ordered) counts[outcome] = (counts[outcome] ?? 0) + 1;
console.log(JSON.stringify({ cases: corpus.cases.length, distinctUrls: ordered.length, counts }, null, 2));
