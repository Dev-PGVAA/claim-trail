import { existsSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const compose = ["compose", "-f", "infra/docker-compose.yml"];

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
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

try {
  await run("docker", [...compose, "up", "-d", "postgres", "searxng"]);
  await waitForPostgres();
  await waitForSearxng();
  await run("bun", ["--cwd", "apps/web", "--env-file", "../../.env.local", "db:migrate"]);
  await run("bun", ["--cwd", "apps/web", "--env-file", "../../.env.local", "db:seed"]);
  await run("bun", ["--cwd", "apps/web", "--env-file", "../../.env.local", "dev"]);
} catch (error) {
  console.error(`Claim Provenance Explorer startup failed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
