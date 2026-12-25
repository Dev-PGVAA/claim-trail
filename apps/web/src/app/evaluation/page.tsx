import { evaluateBenchmark } from "@claim/evaluation";
import { EvaluationDashboard } from "@/components/research";
import { getRepository } from "@/server/repository";

export const dynamic = "force-dynamic";
export default async function Page() { return <EvaluationDashboard report={evaluateBenchmark(await getRepository().list().catch(() => []))}/>; }
