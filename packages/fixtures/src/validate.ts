import { allDemoCases, demoCases, instructionalDemoCase, loadDemoCase } from "./index";
import { analysisSchema, simulateWithoutSourceGroup, toProvJsonLd, validateProvJsonLd } from "@claim/core";

function validateCase(item: (typeof allDemoCases)[number]) {
  const analysis = analysisSchema.parse(loadDemoCase(item.id));
  if (analysis.evidenceSummary?.status !== item.status) {
    throw new Error(`${item.id}: expected status ${item.status}, got ${analysis.evidenceSummary?.status}`);
  }
  if (analysis.nodes.length !== item.expected.nodes) {
    throw new Error(`${item.id}: expected ${item.expected.nodes} nodes, got ${analysis.nodes.length}`);
  }
  if (analysis.evidenceSummary?.primarySourceState !== item.expected.primary) {
    throw new Error(`${item.id}: expected primary=${item.expected.primary}, got ${analysis.evidenceSummary?.primarySourceState}`);
  }
  if (new Set(analysis.nodes.map((node) => node.id)).size !== analysis.nodes.length) {
    throw new Error(`${item.id}: duplicate node id`);
  }
  if (new Set(analysis.edges.map((edge) => edge.id)).size !== analysis.edges.length) {
    throw new Error(`${item.id}: duplicate edge id`);
  }
  if (analysis.edges.some((edge) => edge.validationState === "invalid")) {
    throw new Error(`${item.id}: unexpected invalid edge`);
  }

  // Exact set of edge relation types must match expectations
  const expectedSet = new Set(item.expected.edges);
  const actualSet = new Set(analysis.edges.map((edge) => edge.relationType));
  for (const relation of expectedSet) {
    if (!actualSet.has(relation)) throw new Error(`${item.id}: missing expected relation ${relation}`);
  }
  for (const relation of actualSet) {
    if (!expectedSet.has(relation)) throw new Error(`${item.id}: unexpected relation ${relation}`);
  }

  // Ensure no identical exactText is simultaneously used as both SUPPORTS and REFUTES
  const fragmentsById = new Map(analysis.fragments.map((f) => [f.id, f]));
  const supportTexts = new Set(
    analysis.edges
      .filter((e) => e.relationType === "SUPPORTS" && e.evidenceFragmentId)
      .map((e) => fragmentsById.get(e.evidenceFragmentId!)?.exactText),
  );
  const refuteTexts = new Set(
    analysis.edges
      .filter((e) => e.relationType === "REFUTES" && e.evidenceFragmentId)
      .map((e) => fragmentsById.get(e.evidenceFragmentId!)?.exactText),
  );
  for (const text of supportTexts) {
    if (text && refuteTexts.has(text)) {
      throw new Error(`${item.id}: identical fragment text used for both SUPPORTS and REFUTES`);
    }
  }

  // Verify PROV JSON-LD internal reference integrity
  const prov = toProvJsonLd(analysis);
  const provCheck = validateProvJsonLd(prov);
  if (!provCheck.ok) {
    throw new Error(`${item.id}: unresolved PROV JSON-LD references: ${provCheck.unresolvedIds.join(", ")}`);
  }

  return analysis;
}

for (const item of demoCases) {
  validateCase(item);
}

// Validate the standalone instructional counterfactual demo case
const instructional = validateCase(instructionalDemoCase);
if (instructional.sources.length !== 3 || instructional.evidenceSummary?.independentSourceCount !== 2) {
  throw new Error(`Instructional demo must show 3 publications -> 2 argument groups, got ${instructional.sources.length} -> ${instructional.evidenceSummary?.independentSourceCount}`);
}
const withoutCopyGroup = simulateWithoutSourceGroup(instructional, instructional.sources[1]!.id);
if (!withoutCopyGroup || withoutCopyGroup.excludedSourceIds.length !== 2 || withoutCopyGroup.withoutGroup.status !== "REFUTED") {
  throw new Error("Instructional demo counterfactual (removing copy group) must exclude 2 sources and yield REFUTED.");
}
const withoutTransit = simulateWithoutSourceGroup(instructional, instructional.sources[2]!.id);
if (!withoutTransit || withoutTransit.excludedSourceIds.length !== 1 || withoutTransit.withoutGroup.status !== "SUPPORTED") {
  throw new Error("Instructional demo counterfactual (removing transit notice) must yield SUPPORTED.");
}

console.log(`Validated ${demoCases.length} contract fixtures + 1 instructional counterfactual demo (all nodes, relations, primary states, and PROV-LD links verified).`);
