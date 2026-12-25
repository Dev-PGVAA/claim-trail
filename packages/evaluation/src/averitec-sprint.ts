export type AveritecBlindCase = {
  id: string;
  claim: string;
};

export const averitecSprint = {
  version: "averitec-blind-five-2026-12-26",
  status: "not-run" as const,
  labelsSealed: true as const,
  researchQuestion:
    "How many erroneous citations does the verbatim-quotation requirement filter out, and how many useful arguments does it lose?",
  attribution: "AVeriTeC by Schlichtkrull, Guo, and Vlachos (2023), CC BY-NC 4.0.",
  datasetUrl: "https://github.com/MichSchli/AVeriTeC/blob/main/data/dev.json",
  protocol: [
    "Run each claim blind through search without supplying the dataset URL and without inspecting sealed labels in averitec-gold-sealed.ts.",
    "Log raw model proposals before validation alongside accepted fragments after validation: measure wrong passage IDs and missed relevant quotes in indexed_passage mode, and run a separate verbatim free-quote baseline to compare fabrication filtering.",
    "Manually and independently score (1) quote existence in the saved page and (2) relation accuracy; record all fetch, model, and quote misses.",
    "Unseal gold labels only after all five runs and independent judgments are frozen. Five runs validate the methodology before scaling up.",
  ],
  cases: [
    { id: "averitec-sean-connery-apple", claim: "In a letter to Steve Jobs, Sean Connery refused to appear in an apple commercial." },
    { id: "averitec-trump-taxes-2017", claim: "Donald Trump paid $750 in federal income taxes in 2017." },
    { id: "averitec-mail-ballots-weeks", claim: "Mail-in ballot counting would continue for weeks after November 3, 2020." },
    { id: "averitec-nz-food-bill", claim: "New Zealand's new Food Bill bans gardening." },
    { id: "averitec-border-barriers", claim: "Illegal border crossings decreased in the parts of the US-Mexico border where barriers were deployed." },
  ] satisfies AveritecBlindCase[],
};
