import { evaluateBenchmark } from "@claim/evaluation";
import { PublicProjectPage } from "@/components/research";

export const dynamic = "force-dynamic";
export default function Page() { return <PublicProjectPage report={evaluateBenchmark()}/>; }
