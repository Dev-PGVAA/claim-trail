import { configuredProviders } from "./providers";

export type ReadinessSnapshot = {
  fixtures: { ready: true; count: number };
  storage: { ready: true; mode: "postgres" | "memory" };
  search: { ready: boolean; provider: string | null };
  model: { ready: boolean; provider: string | null };
};

export function getReadinessSnapshot(fixtureCount: number): ReadinessSnapshot {
  const { search, model } = configuredProviders();
  return {
    fixtures: { ready: true, count: fixtureCount },
    storage: { ready: true, mode: process.env.DATABASE_URL?.trim() ? "postgres" : "memory" },
    search: { ready: Boolean(search), provider: search?.identifier ?? null },
    model: { ready: Boolean(model), provider: model?.identifier ?? null },
  };
}
