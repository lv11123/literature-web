export type OpenAccessStatus = "open" | "closed" | "unknown";

export type PaperRecord = {
  title: string;
  authors: string[];
  abstract: string | null;
  year: number | null;
  venue: string | null;
  identifier: string | null;
  citationCount: number | null;
  sources: string[];
  openAccessStatus: OpenAccessStatus;
  pdfUrl: string | null;
  officialUrl: string | null;
};

export type DeduplicatedPaper = PaperRecord & {
  sourceRecords: PaperRecord[];
};

export type SearchResultPaper = PaperRecord & {
  sourceRecords?: PaperRecord[];
};
