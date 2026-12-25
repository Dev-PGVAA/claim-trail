import { demoCases, loadDemoCase } from "@claim/fixtures";
import { getRepository } from "./repository";
import { prepareFixtureAnalysis } from "./provenance";

const repository = getRepository();
try {
  for (const demoCase of demoCases) await repository.save(prepareFixtureAnalysis(loadDemoCase(demoCase.id), await repository.list()));
  console.log(`Seeded ${demoCases.length} demo analyses.`);
} finally {
  await repository.close?.();
}
