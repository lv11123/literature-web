import type { SearchResultPaper } from "./paper";

export type SearchSource = "OpenAlex" | "Crossref" | "arXiv";

export type SearchScope = "metadata" | "fulltext";

export type YearFilter = "last-5-years" | "all";

export type OpenAccessFilter = "all" | "open-only";

export type SearchSort = "relevance" | "newest" | "citations";

export type SearchRequest = {
  keyword: string;
  scope: SearchScope;
  sources: SearchSource[];
  year: YearFilter;
  openAccess: OpenAccessFilter;
  sort: SearchSort;
  page: number;
  pageSize: 20;
};

export type SearchSourceStatus =
  "idle" | "loading" | "queued" | "success" | "timeout" | "error";

export type SearchSourceError = {
  code:
    | "rate_limited"
    | "timeout"
    | "unavailable"
    | "invalid_response"
    | "unsupported"
    | "unknown";
  message: string;
};

export type SearchSourceState = {
  status: SearchSourceStatus;
  error: SearchSourceError | null;
};

export type SearchResponse = {
  papers: SearchResultPaper[];
  total: number;
  page: number;
  pageSize: 20;
  sources: Record<SearchSource, SearchSourceState>;
};
