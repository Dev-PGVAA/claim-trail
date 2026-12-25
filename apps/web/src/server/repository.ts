import { Pool } from "pg";
import type { Analysis } from "@claim/core";
import { demoCases, loadDemoCase } from "@claim/fixtures";
import { prepareFixtureAnalysis } from "./provenance";

export interface AnalysisRepository {
  save(analysis: Analysis): Promise<Analysis>;
  get(id: string): Promise<Analysis | null>;
  list(): Promise<Analysis[]>;
  remove(id: string): Promise<boolean>;
  close?(): Promise<void>;
}

class MemoryRepository implements AnalysisRepository {
  private readonly values = new Map<string, Analysis>();
  constructor() {
    for (const demoCase of demoCases) {
      const prepared = prepareFixtureAnalysis(loadDemoCase(demoCase.id), [...this.values.values()]);
      this.values.set(prepared.id, structuredClone(prepared));
    }
  }
  async save(analysis: Analysis) { this.values.set(analysis.id, structuredClone(analysis)); return analysis; }
  async get(id: string) { const value = this.values.get(id); return value ? structuredClone(value) : null; }
  async list() { return [...this.values.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((value) => structuredClone(value)); }
  async remove(id: string) { return this.values.delete(id); }
}

class PostgresRepository implements AnalysisRepository {
  constructor(private readonly pool: Pool) {}
  async save(analysis: Analysis) {
    await this.pool.query(`INSERT INTO analyses (id, payload, created_at, updated_at) VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`, [analysis.id, analysis, analysis.createdAt, analysis.updatedAt]);
    return analysis;
  }
  async get(id: string) { const result = await this.pool.query<{ payload: Analysis }>("SELECT payload FROM analyses WHERE id = $1", [id]); return result.rows[0]?.payload ?? null; }
  async list() { const result = await this.pool.query<{ payload: Analysis }>("SELECT payload FROM analyses ORDER BY updated_at DESC"); return result.rows.map((row) => row.payload); }
  async remove(id: string) { const result = await this.pool.query("DELETE FROM analyses WHERE id = $1", [id]); return result.rowCount === 1; }
  async close() { await this.pool.end(); }
}

declare global { var claimRepository: AnalysisRepository | undefined; }

export function getRepository(): AnalysisRepository {
  if (!globalThis.claimRepository) {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (connectionString) {
      const connection = new URL(connectionString);
      globalThis.claimRepository = new PostgresRepository(new Pool({ connectionString, password: decodeURIComponent(connection.password) }));
    } else globalThis.claimRepository = new MemoryRepository();
  }
  return globalThis.claimRepository;
}
