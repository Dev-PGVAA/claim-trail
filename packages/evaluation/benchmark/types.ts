export const labels = ["Supported", "Refuted", "Conflicting Evidence/Cherrypicking", "Not Enough Evidence"] as const;
export type Label = typeof labels[number];

export type Case = {
  id: string;
  language: "en" | "ru";
  claim: string;
  gold: Label;
  sources: string[];
  tags: string[];
  factCheck?: string;
  publisher?: string;
  anchor?: string;
};

export type Snapshot = {
  requestedUrl: string;
  finalUrl: string;
  fetchedAt: string;
  outcome: string;
  status: number | null;
  responseType: string | null;
  elapsedMs: number;
  textLength?: number;
  sha256?: string;
  error?: string;
};

export type SnapshotIndex = {
  corpusVersion: string;
  corpusSha256: string;
  startedAt: string;
  completedAt: string;
  snapshots: Snapshot[];
  anchorMatches: Record<string, string[]>;
};
