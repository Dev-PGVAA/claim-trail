import { AnalyzeFlow } from "@/components/explorer";
import { isPublicDemoMode } from "@/server/runtime-mode";

type SearchParams = {
  claim?: string | string[];
  original?: string | string[];
  sourceUrl?: string | string[];
  atomic?: string | string[];
  index?: string | string[];
  confirm?: string | string[];
};

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? "") : "");

export default async function AnalyzePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const claim = first(params.claim);
  const original = first(params.original);
  const sourceUrl = first(params.sourceUrl);
  const rawAtomic = params.atomic;
  const atomicClaims = Array.isArray(rawAtomic)
    ? rawAtomic.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 4)
    : typeof rawAtomic === "string" && rawAtomic.trim()
      ? [rawAtomic]
      : [];
  const parsedIndex = Number(first(params.index));
  const initialAtomicIndex = Number.isInteger(parsedIndex) && parsedIndex >= 0 ? parsedIndex : 0;
  const startAtConfirm = first(params.confirm) === "1" && Boolean(claim.trim());
  return (
    <AnalyzeFlow
      initialClaim={claim}
      initialOriginal={original}
      initialSourceUrl={sourceUrl}
      initialAtomicClaims={atomicClaims}
      initialAtomicIndex={initialAtomicIndex}
      startAtConfirm={startAtConfirm}
      publicDemoMode={isPublicDemoMode()}
    />
  );
}
