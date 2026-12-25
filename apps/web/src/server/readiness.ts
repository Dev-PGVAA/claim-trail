import { configuredProviders } from "./providers";
import { isPublicDemoMode } from "./runtime-mode";
import { ensureRootEnvLoaded } from "./env";

export type ReadinessSnapshot = {
  publicDemoMode: boolean;
  fixtures: { ready: true; count: number };
  storage: { ready: true; mode: "postgres" | "memory" };
  search: { ready: boolean; provider: string | null; fallback: string; tavilyInactive: boolean };
  model: { ready: boolean; provider: string | null };
};

export function getReadinessSnapshot(fixtureCount: number): ReadinessSnapshot {
  ensureRootEnvLoaded();
  const publicDemoMode = isPublicDemoMode();
  const { search, model, tavilyKeyPresentButInactive } = configuredProviders();
  return {
    publicDemoMode,
    fixtures: { ready: true, count: fixtureCount },
    storage: { ready: true, mode: !publicDemoMode && process.env.DATABASE_URL?.trim() ? "postgres" : "memory" },
    search: {
      ready: Boolean(search),
      provider: search?.identifier ?? null,
      fallback: "open-knowledge:wikipedia+europepmc",
      tavilyInactive: tavilyKeyPresentButInactive,
    },
    model: { ready: Boolean(model), provider: model?.identifier ?? null },
  };
}
