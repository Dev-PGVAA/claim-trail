import { allDemoCases, loadDemoCase } from "@claim/fixtures";
import { getRepository } from "./repository";
import { prepareFixtureAnalysis } from "./provenance";

const repository = getRepository();
try {
  let inserted = 0;
  let preserved = 0;
  for (const demoCase of allDemoCases) {
    const base = loadDemoCase(demoCase.id);
    const urls = base.sources.map((source) => source.canonicalUrl);
    const priorVersions = await repository.latestSourceVersionsByUrls(urls);
    const prepared = prepareFixtureAnalysis(base, priorVersions);
    const added = await repository.saveIfAbsent(prepared);
    if (added) inserted += 1;
    else preserved += 1;
  }
  console.log(`Seeded ${inserted} demo analyses (${preserved} existing preserved without overwriting edits).`);
} finally {
  await repository.close?.();
}
