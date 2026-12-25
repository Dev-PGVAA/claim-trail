import { existsSync, readFileSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const compose = ["compose", "-f", "infra/docker-compose.yml"];

function loadRootEnvFile(path) {
  const result = {};
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim().replace(/^export\s+/, "");
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    if (key) result[key] = value;
  }
  return result;
}

function run(command, args, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", env: { ...extraEnv, ...process.env } });
    child.on("error", reject);
    child.on("exit", (code, signal) => code === 0 || signal === "SIGINT" || signal === "SIGTERM" ? resolve() : reject(new Error(`${command} exited with code ${code ?? signal ?? "unknown"}.`)));
  });
}

async function waitForPostgres() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      await execFileAsync("docker", [...compose, "exec", "-T", "postgres", "pg_isready", "-U", "claim", "-d", "claim_provenance"]);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  }
  throw new Error("PostgreSQL did not become ready within 30 seconds.");
}

async function waitForSearxng() {
  for (let attempt = 1; attempt <= 15; attempt += 1) {
    try {
      const response = await fetch("http://127.0.0.1:8888/healthz", { signal: AbortSignal.timeout(1_500) });
      if (response.ok) return;
    } catch { /* wait */ }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  console.warn("SearXNG did not report ready yet; live search will retry or fall back to open-knowledge search.");
}

if (!existsSync(".env.local")) throw new Error("Missing .env.local. Run `cp .env.example .env.local` before starting the project.");

const rootEnv = loadRootEnvFile(".env.local");

try {
  await run("docker", [...compose, "up", "-d", "postgres", "searxng"]);
  await waitForPostgres();
  await waitForSearxng();
  await run("bun", ["--cwd", "apps/web", "--env-file", "../../.env.local", "db:migrate"], rootEnv);
  await run("bun", ["--cwd", "apps/web", "--env-file", "../../.env.local", "db:seed"], rootEnv);
  await run("bun", ["--cwd", "apps/web", "--env-file", "../../.env.local", "dev"], rootEnv);
} catch (error) {
  console.error(`Claim Provenance Explorer startup failed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
