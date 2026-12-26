import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

let loaded = false;

export function parseDotEnv(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim().replace(/^export\s+/, "");
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

/**
 * Loads monorepo-root .env.local into process.env for keys that are strictly undefined,
 * so running `bun --cwd apps/web dev` or `next dev` finds local provider keys automatically
 * while preserving explicit shell overrides (e.g. DATABASE_URL="", PUBLIC_DEMO_MODE=true)
 * and never polluting unit tests.
 */
export function ensureRootEnvLoaded(): void {
  if (loaded) return;
  loaded = true;
  if (process.env.NODE_ENV === "test") return;
  if (process.env.PUBLIC_DEMO_MODE?.trim().toLowerCase() === "true") return;

  const candidates = [
    resolve(process.cwd(), ".env.local"),
    resolve(process.cwd(), "../../.env.local"),
  ];
  for (const filePath of candidates) {
    if (!existsSync(/*turbopackIgnore: true*/ filePath)) continue;
    try {
      const parsed = parseDotEnv(readFileSync(/*turbopackIgnore: true*/ filePath, "utf8"));
      for (const [key, value] of Object.entries(parsed)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }
      return;
    } catch {
      /* ignore unreadable env file */
    }
  }
}
