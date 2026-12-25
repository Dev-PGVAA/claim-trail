import type { Language } from "@/components/i18n";

export type AnalyzeFieldErrors = { claim?: string; sourceUrl?: string; confirmedClaim?: string };

const copy = {
  en: {
    short: "Use at least 20 characters so the claim is specific enough to trace.",
    long: "Keep the claim to 500 characters or fewer.",
    url: "Enter a complete public HTTP(S) article URL.",
  },
  ru: {
    short: "Добавьте минимум 20 символов, чтобы утверждение можно было проверить точно.",
    long: "Сократите утверждение до 500 символов.",
    url: "Введите полный адрес публичной статьи по HTTP(S).",
  },
} as const;

export function validateAnalyzeDraft(claim: string, sourceUrl: string, language: Language): AnalyzeFieldErrors {
  const errors: AnalyzeFieldErrors = {};
  const length = claim.trim().length;
  if (length < 20) errors.claim = copy[language].short;
  else if (length > 500) errors.claim = copy[language].long;
  if (sourceUrl.trim()) {
    try {
      const url = new URL(sourceUrl.trim());
      if (url.protocol !== "http:" && url.protocol !== "https:") errors.sourceUrl = copy[language].url;
    } catch {
      errors.sourceUrl = copy[language].url;
    }
  }
  return errors;
}

export function validateConfirmedClaim(claim: string, language: Language): AnalyzeFieldErrors {
  const error = validateAnalyzeDraft(claim, "", language).claim;
  return error ? { confirmedClaim: error } : {};
}
