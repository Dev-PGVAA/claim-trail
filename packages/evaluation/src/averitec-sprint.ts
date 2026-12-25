export type AveritecSprintCase = {
  id: string;
  claim: string;
  expectedLabel: "Supported" | "Refuted" | "Not Enough Evidence";
  evidenceUrl: string;
};

export const averitecSprint = {
  version: "averitec-dev-five-2026-08-13",
  status: "not-run" as const,
  attribution: "AVeriTeC by Schlichtkrull, Guo, and Vlachos (2023), CC BY-NC 4.0.",
  datasetUrl: "https://github.com/MichSchli/AVeriTeC/blob/main/data/dev.json",
  protocol: [
    "Run each claim through provider search without supplying the dataset evidence URL.",
    "Record the returned relation, exact-quote validity, source recovery, and total duration.",
    "Compare the result with the dataset label; do not score an unrun or provider-limited case as correct.",
  ],
  cases: [
    { id: "averitec-sean-connery-apple", claim: "In a letter to Steve Jobs, Sean Connery refused to appear in an apple commercial.", expectedLabel: "Refuted", evidenceUrl: "https://web.archive.org/web/20201202085933/https://scoopertino.com/about-scoopertino/" },
    { id: "averitec-trump-taxes-2017", claim: "Donald Trump paid $750 in federal income taxes in 2017.", expectedLabel: "Supported", evidenceUrl: "https://web.archive.org/web/20210212182804/https://www.nytimes.com/2020/09/29/us/trump-750-taxes.html" },
    { id: "averitec-mail-ballots-weeks", claim: "Mail-in ballot counting would continue for weeks after November 3, 2020.", expectedLabel: "Refuted", evidenceUrl: "https://web.archive.org/web/20230324140705/https://www.sos.ca.gov/elections/voter-registration/vote-mail" },
    { id: "averitec-nz-food-bill", claim: "New Zealand's new Food Bill bans gardening.", expectedLabel: "Refuted", evidenceUrl: "https://bills.parliament.nz/v/6/56275ad2-bbfc-428a-8102-4062c823904d" },
    { id: "averitec-border-barriers", claim: "Illegal border crossings decreased in the parts of the US-Mexico border where barriers were deployed.", expectedLabel: "Not Enough Evidence", evidenceUrl: "https://web.archive.org/web/20230326225859/https://www.cbp.gov/newsroom/stats/southwest-land-border-encounters" },
  ] satisfies AveritecSprintCase[],
};
