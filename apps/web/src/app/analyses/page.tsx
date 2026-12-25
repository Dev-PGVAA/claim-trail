import { AnalysisLibrary } from "@/components/explorer";
import { getRepository } from "@/server/repository";

export const dynamic = "force-dynamic";
export default async function AnalysesPage() { return <AnalysisLibrary initialAnalyses={await getRepository().list()}/>; }
