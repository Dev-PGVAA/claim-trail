import { evaluateBenchmark } from "@claim/evaluation";
import { TechnicalPaperPage } from "@/components/research";

export const dynamic = "force-dynamic";
export default function Page() { return <TechnicalPaperPage report={evaluateBenchmark()}/>; }
