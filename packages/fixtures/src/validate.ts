import { demoCases, loadDemoCase } from "./index";
import { analysisSchema } from "@claim/core";

for (const item of demoCases) {
  const analysis = analysisSchema.parse(loadDemoCase(item.id));
  if (analysis.evidenceSummary?.status !== item.status) throw new Error(`${item.id}: expected ${item.status}, got ${analysis.evidenceSummary?.status}`);
  if (new Set(analysis.nodes.map((node) => node.id)).size !== analysis.nodes.length) throw new Error(`${item.id}: duplicate node id`);
  if (new Set(analysis.edges.map((edge) => edge.id)).size !== analysis.edges.length) throw new Error(`${item.id}: duplicate edge id`);
  if (analysis.edges.some((edge) => edge.validationState === "invalid")) throw new Error(`${item.id}: unexpected invalid edge`);
  for (const relation of item.expected.edges) if (!analysis.edges.some((edge) => edge.relationType === relation)) throw new Error(`${item.id}: missing ${relation}`);
}
console.log(`Validated ${demoCases.length} reproducible demo fixtures.`);
