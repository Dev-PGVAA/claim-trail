import { claimInputSchema } from "./types";

const letters = /\p{L}/gu;
const supportedLetter = /^[\p{Script=Latin}\p{Script=Cyrillic}]$/u;
const sentenceEnding = /[.!?]$/;

export function validateClaim(input: string) {
  const result = claimInputSchema.safeParse(input);
  if (!result.success) return { ok: false as const, message: result.error.issues[0]?.message ?? "Invalid claim." };
  const claimLetters = result.data.match(letters) ?? [];
  if (!claimLetters.length || claimLetters.some((letter) => !supportedLetter.test(letter))) return { ok: false as const, message: "Enter a claim in English or Russian." };
  if (result.data.split(/\s+/).length < 4) return { ok: false as const, message: "Enter one complete, verifiable statement." };
  return { ok: true as const, value: result.data };
}

export function normalizeClaim(input: string) {
  const checked = validateClaim(input);
  if (!checked.ok) return checked;
  const normalized = checked.value.replace(/\s+/g, " ").replace(/^\s*(?:claim|statement|утверждение|тезис)\s*:\s*/i, "");
  return {
    ok: true as const,
    value: sentenceEnding.test(normalized) ? normalized : `${normalized}.`,
    warnings: /[;,]|(?:^|\s)(?:and|but|while|whereas|и|а|но|однако|пока|тогда как)(?:\s|$)/i.test(normalized) ? ["If this includes independent facts, edit it to keep one atomic claim."] : [],
  };
}

export function decomposeClaim(input: string): string[] {
  const normalized = input.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  const candidates = normalized.split(/\s*;\s*|,?\s+(?:and|but|while|whereas|и|а|но|однако|тогда как)\s+/i)
    .map((part) => part.trim().replace(/^[,;:\s]+|[,;:\s]+$/g, ""))
    .filter((part) => part.split(/\s+/).length >= 4)
    .slice(0, 4)
    .map((part) => sentenceEnding.test(part) ? part : `${part}.`);
  return candidates.length > 1 ? candidates : [sentenceEnding.test(normalized) ? normalized : `${normalized}.`];
}
