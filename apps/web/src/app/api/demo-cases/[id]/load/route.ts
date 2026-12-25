import { NextRequest, NextResponse } from "next/server";
import { loadDemoCase } from "@claim/fixtures";
import { getRepository } from "@/server/repository";
import { isPublicDemoMode } from "@/server/runtime-mode";
import { error, idFrom, noStore } from "../../../_lib";
import { prepareFixtureAnalysis } from "@/server/provenance";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const demoId = await idFrom(params);
  let base;
  try {
    base = loadDemoCase(demoId);
  } catch {
    return error("Demo case not found.", "NOT_FOUND", 404, { stage: "request" });
  }

  const body = await request.json().catch(() => ({})) as { copy?: unknown; reset?: unknown } | null;
  const wantCopy = body?.copy === true;
  const wantReset = body?.reset === true;

  if (isPublicDemoMode()) {
    const prepared = prepareFixtureAnalysis(base, []);
    return NextResponse.json({ analysis: prepared }, noStore);
  }

  try {
    const repository = getRepository();
    if (wantCopy) {
      const copyAnalysis = { ...base, id: `copy:${demoId}:${crypto.randomUUID().slice(0, 8)}`, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      const priorVersions = await repository.latestSourceVersionsByUrls(copyAnalysis.sources.map((s) => s.canonicalUrl));
      const prepared = prepareFixtureAnalysis(copyAnalysis, priorVersions);
      await repository.save(prepared);
      return NextResponse.json({ analysis: prepared }, { status: 201, ...noStore });
    }

    if (!wantReset) {
      const existing = await repository.get(base.id);
      if (existing) return NextResponse.json({ analysis: existing }, noStore);
    }

    const priorVersions = await repository.latestSourceVersionsByUrls(base.sources.map((s) => s.canonicalUrl));
    const prepared = prepareFixtureAnalysis(base, priorVersions);
    await repository.save(prepared);
    return NextResponse.json({ analysis: prepared }, noStore);
  } catch {
    return error("The local analysis store is unavailable. Check DATABASE_URL and database readiness, then retry.", "PERSISTENCE_UNAVAILABLE", 503, { stage: "persistence", retryable: true });
  }
}
