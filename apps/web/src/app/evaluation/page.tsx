import { evaluateBenchmark } from "@claim/evaluation";
import { EvaluationDashboard } from "@/components/research";
import { getRepository } from "@/server/repository";
import { isPublicDemoMode } from "@/server/runtime-mode";

export const dynamic = "force-dynamic";
export default async function Page() {
  const analyses = isPublicDemoMode() ? [] : await getRepository().list().catch(() => []);
  return <EvaluationDashboard report={evaluateBenchmark(analyses)}/>;
}
