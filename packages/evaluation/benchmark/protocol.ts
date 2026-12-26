import en from "./corpus-en.json";
import ru from "./corpus-ru.json";

import type { Case } from "./types";

export const corpus = {
  version: en.version,
  cases: [
    ...en.cases,
    ...ru.map((entry) => ({ ...entry, language: "ru", gold: "Supported", tags: entry.tags ?? [] })),
  ] as Case[],
};
