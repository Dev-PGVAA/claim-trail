import { AnalysisLibrary } from "@/components/explorer";
import { getRepository } from "@/server/repository";
import { isPublicDemoMode } from "@/server/runtime-mode";

export const dynamic = "force-dynamic";

export default async function AnalysesPage() {
  const publicDemoMode = isPublicDemoMode();
  const page = await getRepository().listSummaries({ limit: 30, offset: 0, demosOnly: publicDemoMode });
  return <AnalysisLibrary initialAnalyses={page.items} total={page.total} limit={page.limit} publicDemoMode={publicDemoMode}/>;
}
