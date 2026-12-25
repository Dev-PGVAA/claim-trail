import { Pool } from "pg";
import type { Analysis, EvidenceSummary, SourceVersion } from "@claim/core";
import { allDemoCases, loadDemoCase } from "@claim/fixtures";
import { prepareFixtureAnalysis } from "./provenance";
import { isBuiltInDemoId, isPublicDemoMode } from "./runtime-mode";
import { ensureRootEnvLoaded } from "./env";

export type AnalysisSummary = {
  id: string;
  confirmedClaim: string;
  originalInput: string;
  status: Analysis["status"];
  mode: Analysis["mode"];
  locale?: "en" | "ru";
  createdAt: string;
  updatedAt: string;
  evidenceSummary: EvidenceSummary | null;
  sourceCount: number;
  validatedFragmentCount: number;
  durationMs: number;
  hasCorrections: boolean;
};

export type ListSummariesOptions = {
  limit?: number;
  offset?: number;
  demosOnly?: boolean;
};

export type ListSummariesResult = {
  items: AnalysisSummary[];
  total: number;
  limit: number;
  offset: number;
};

export interface AnalysisRepository {
  save(analysis: Analysis): Promise<Analysis>;
  saveIfAbsent(analysis: Analysis): Promise<boolean>;
  get(id: string): Promise<Analysis | null>;
  list(): Promise<Analysis[]>;
  listSummaries(options?: ListSummariesOptions): Promise<ListSummariesResult>;
  latestSourceVersionsByUrls(canonicalUrls: string[]): Promise<SourceVersion[]>;
  remove(id: string): Promise<boolean>;
  close?(): Promise<void>;
}

export function summarizeAnalysis(analysis: Analysis): AnalysisSummary {
  return {
    id: analysis.id,
    confirmedClaim: analysis.confirmedClaim,
    originalInput: analysis.originalInput,
    status: analysis.status,
    mode: analysis.mode,
    locale: analysis.locale,
    createdAt: analysis.createdAt,
    updatedAt: analysis.updatedAt,
    evidenceSummary: analysis.evidenceSummary,
    sourceCount: analysis.sources.length,
    validatedFragmentCount: analysis.fragments.filter((fragment) => fragment.validationState === "valid").length,
    durationMs: analysis.runReport?.durationMs ?? 0,
    hasCorrections: analysis.edges.some((edge) => Boolean(edge.originalRelationType)),
  };
}

class MemoryRepository implements AnalysisRepository {
  private readonly values = new Map<string, Analysis>();
  constructor() {
    for (const demoCase of allDemoCases) {
      const prepared = prepareFixtureAnalysis(loadDemoCase(demoCase.id), [...this.values.values()]);
      this.values.set(prepared.id, structuredClone(prepared));
    }
  }
  async save(analysis: Analysis) {
    this.values.set(analysis.id, structuredClone(analysis));
    return analysis;
  }
  async saveIfAbsent(analysis: Analysis) {
    if (this.values.has(analysis.id)) return false;
    this.values.set(analysis.id, structuredClone(analysis));
    return true;
  }
  async get(id: string) {
    const value = this.values.get(id);
    return value ? structuredClone(value) : null;
  }
  async list() {
    return [...this.values.values()]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((value) => structuredClone(value));
  }
  async listSummaries(options: ListSummariesOptions = {}): Promise<ListSummariesResult> {
    const limit = Math.min(100, Math.max(1, options.limit ?? 30));
    const offset = Math.max(0, options.offset ?? 0);
    const sorted = [...this.values.values()]
      .filter((item) => !options.demosOnly || isBuiltInDemoId(item.id))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return {
      items: sorted.slice(offset, offset + limit).map(summarizeAnalysis),
      total: sorted.length,
      limit,
      offset,
    };
  }
  async latestSourceVersionsByUrls(canonicalUrls: string[]): Promise<SourceVersion[]> {
    const wanted = new Set(canonicalUrls);
    if (!wanted.size) return [];
    const latest = new Map<string, SourceVersion>();
    for (const analysis of this.values.values()) {
      for (const version of analysis.sourceVersions ?? []) {
        if (!wanted.has(version.canonicalUrl)) continue;
        const current = latest.get(version.canonicalUrl);
        if (!current || version.capturedAt.localeCompare(current.capturedAt) > 0) {
          latest.set(version.canonicalUrl, structuredClone(version));
        }
      }
    }
    return [...latest.values()];
  }
  async remove(id: string) {
    return this.values.delete(id);
  }
}

class PostgresRepository implements AnalysisRepository {
  constructor(private readonly pool: Pool) {}
  async save(analysis: Analysis) {
    await this.pool.query(
      `INSERT INTO analyses (id, payload, created_at, updated_at) VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`,
      [analysis.id, analysis, analysis.createdAt, analysis.updatedAt],
    );
    return analysis;
  }
  async saveIfAbsent(analysis: Analysis) {
    const result = await this.pool.query(
      `INSERT INTO analyses (id, payload, created_at, updated_at) VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO NOTHING`,
      [analysis.id, analysis, analysis.createdAt, analysis.updatedAt],
    );
    return (result.rowCount ?? 0) > 0;
  }
  async get(id: string) {
    const result = await this.pool.query<{ payload: Analysis }>("SELECT payload FROM analyses WHERE id = $1", [id]);
    return result.rows[0]?.payload ?? null;
  }
  async list() {
    const result = await this.pool.query<{ payload: Analysis }>("SELECT payload FROM analyses ORDER BY updated_at DESC");
    return result.rows.map((row) => row.payload);
  }
  async listSummaries(options: ListSummariesOptions = {}): Promise<ListSummariesResult> {
    const limit = Math.min(100, Math.max(1, options.limit ?? 30));
    const offset = Math.max(0, options.offset ?? 0);
    const demoFilter = options.demosOnly ? "WHERE id LIKE 'demo:%'" : "";
    const result = await this.pool.query<{
      id: string;
      confirmed_claim: string;
      original_input: string;
      status: Analysis["status"];
      mode: Analysis["mode"];
      locale: "en" | "ru" | null;
      created_at: string;
      updated_at: string;
      evidence_summary: EvidenceSummary | null;
      source_count: number;
      validated_fragment_count: number;
      duration_ms: number;
      has_corrections: boolean;
      total_count: string;
    }>(
      `SELECT
         id,
         payload->>'confirmedClaim' AS confirmed_claim,
         payload->>'originalInput' AS original_input,
         payload->>'status' AS status,
         payload->>'mode' AS mode,
         payload->>'locale' AS locale,
         payload->>'createdAt' AS created_at,
         payload->>'updatedAt' AS updated_at,
         payload->'evidenceSummary' AS evidence_summary,
         COALESCE(jsonb_array_length(payload->'sources'), 0) AS source_count,
         (SELECT count(*)::int FROM jsonb_array_elements(COALESCE(payload->'fragments', '[]'::jsonb)) f WHERE f->>'validationState' = 'valid') AS validated_fragment_count,
         COALESCE((payload->'runReport'->>'durationMs')::int, 0) AS duration_ms,
         EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(payload->'edges', '[]'::jsonb)) e WHERE e->>'originalRelationType' IS NOT NULL) AS has_corrections,
         COUNT(*) OVER() AS total_count
       FROM analyses
       ${demoFilter}
       ORDER BY updated_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    const total = result.rows.length ? Number(result.rows[0]!.total_count) : 0;
    return {
      items: result.rows.map((row) => ({
        id: row.id,
        confirmedClaim: row.confirmed_claim ?? "",
        originalInput: row.original_input ?? "",
        status: row.status,
        mode: row.mode,
        ...(row.locale === "en" || row.locale === "ru" ? { locale: row.locale } : {}),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        evidenceSummary: row.evidence_summary,
        sourceCount: Number(row.source_count ?? 0),
        validatedFragmentCount: Number(row.validated_fragment_count ?? 0),
        durationMs: Number(row.duration_ms ?? 0),
        hasCorrections: Boolean(row.has_corrections),
      })),
      total,
      limit,
      offset,
    };
  }
  async latestSourceVersionsByUrls(canonicalUrls: string[]): Promise<SourceVersion[]> {
    const unique = [...new Set(canonicalUrls)];
    if (!unique.length) return [];
    const result = await this.pool.query<{ version: SourceVersion }>(
      `SELECT DISTINCT ON (v->>'canonicalUrl') v AS version
       FROM analyses,
            jsonb_array_elements(COALESCE(payload->'sourceVersions', '[]'::jsonb)) AS v
       WHERE v->>'canonicalUrl' = ANY($1::text[])
       ORDER BY v->>'canonicalUrl', v->>'capturedAt' DESC`,
      [unique],
    );
    return result.rows.map((row) => row.version);
  }
  async remove(id: string) {
    const result = await this.pool.query("DELETE FROM analyses WHERE id = $1", [id]);
    return result.rowCount === 1;
  }
  async close() {
    await this.pool.end();
  }
}

declare global {
  var claimRepository: AnalysisRepository | undefined;
  var publicDemoRepository: AnalysisRepository | undefined;
}

export function getRepository(): AnalysisRepository {
  ensureRootEnvLoaded();
  if (isPublicDemoMode()) {
    if (!globalThis.publicDemoRepository) {
      globalThis.publicDemoRepository = new MemoryRepository();
    }
    return globalThis.publicDemoRepository;
  }
  if (!globalThis.claimRepository) {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (connectionString) {
      const connection = new URL(connectionString);
      globalThis.claimRepository = new PostgresRepository(new Pool({ connectionString, password: decodeURIComponent(connection.password) }));
    } else {
      globalThis.claimRepository = new MemoryRepository();
    }
  }
  return globalThis.claimRepository;
}
