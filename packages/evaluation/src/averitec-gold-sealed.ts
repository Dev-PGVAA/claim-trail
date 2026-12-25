/**
 * Sealed gold answer key for the 5-case AVeriTeC feasibility sprint (Section E4).
 * Kept separate from the blind runner manifest so the executor cannot read labels
 * before saving live runs and logging raw model proposals vs validated quotes.
 */
export type SealedAveritecLabel = {
  id: string;
  expectedLabel: "Supported" | "Refuted" | "Not Enough Evidence";
  evidenceUrl: string;
};

export const sealedAveritecGoldKey: SealedAveritecLabel[] = [
  { id: "averitec-sean-connery-apple", expectedLabel: "Refuted", evidenceUrl: "https://web.archive.org/web/20201202085933/https://scoopertino.com/about-scoopertino/" },
  { id: "averitec-trump-taxes-2017", expectedLabel: "Supported", evidenceUrl: "https://web.archive.org/web/20210212182804/https://www.nytimes.com/2020/09/29/us/trump-750-taxes.html" },
  { id: "averitec-mail-ballots-weeks", expectedLabel: "Refuted", evidenceUrl: "https://web.archive.org/web/20230324140705/https://www.sos.ca.gov/elections/voter-registration/vote-mail" },
  { id: "averitec-nz-food-bill", expectedLabel: "Refuted", evidenceUrl: "https://bills.parliament.nz/v/6/56275ad2-bbfc-428a-8102-4062c823904d" },
  { id: "averitec-border-barriers", expectedLabel: "Not Enough Evidence", evidenceUrl: "https://web.archive.org/web/20230326225859/https://www.cbp.gov/newsroom/stats/southwest-land-border-encounters" },
];
