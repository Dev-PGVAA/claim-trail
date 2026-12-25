import { AnalyzeFlow } from "@/components/explorer";

export default async function AnalyzePage({ searchParams }: { searchParams: Promise<{ claim?: string | string[] }> }) {
  const value = (await searchParams).claim;
  return <AnalyzeFlow initialClaim={typeof value === "string" ? value : ""}/>;
}
