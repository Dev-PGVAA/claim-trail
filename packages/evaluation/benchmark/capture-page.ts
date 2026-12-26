import { createHash } from "node:crypto";
import { join } from "node:path";
import { safePublicUrl } from "../../core/src";
import { accessBarrierProblem, extractReadableText } from "../../../apps/web/src/server/fetcher";
import type { Snapshot } from "./types";

const maxBytes = 1_000_000;
const timeoutMs = 8_000;
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

export async function capture(directory: string, requestedUrl: string): Promise<Snapshot> {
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
