import type { SavedSearchInput } from "../types/saved-search";
import type {
  OpenAccessFilter,
  SearchScope,
  SearchSort,
  SearchSource,
  YearFilter,
} from "../types/search";

const SEARCH_SOURCES: SearchSource[] = ["OpenAlex", "Crossref", "arXiv"];
const SEARCH_SCOPES: SearchScope[] = ["metadata", "fulltext"];
const YEAR_FILTERS: YearFilter[] = ["last-5-years", "all"];
const OPEN_ACCESS_FILTERS: OpenAccessFilter[] = ["all", "open-only"];
const SEARCH_SORTS: SearchSort[] = ["relevance", "newest", "citations"];
const MAX_KEYWORD_LENGTH = 500;

export function parseSavedSearchInput(value: unknown): SavedSearchInput | null {
  if (!isRecord(value) || typeof value.keyword !== "string") {
    return null;
  }

  const sources = parseSources(value.sources);
  if (
    value.keyword.trim().length === 0 ||
    value.keyword.length > MAX_KEYWORD_LENGTH ||
    !isOneOf(value.scope, SEARCH_SCOPES) ||
    !sources ||
    !isOneOf(value.year, YEAR_FILTERS) ||
    !isOneOf(value.openAccess, OPEN_ACCESS_FILTERS) ||
    !isOneOf(value.sort, SEARCH_SORTS)
  ) {
    return null;
  }

  return {
    keyword: value.keyword,
    scope: value.scope,
    sources,
    year: value.year,
    openAccess: value.openAccess,
    sort: value.sort,
  };
}

function parseSources(value: unknown): SearchSource[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }

  const sources = Array.from(new Set(value));
  if (
    sources.length !== value.length ||
    !sources.every((source): source is SearchSource =>
      isOneOf(source, SEARCH_SOURCES),
    )
  ) {
    return null;
  }

  return sources;
}

function isOneOf<const T extends readonly string[]>(
  value: unknown,
  allowed: T,
): value is T[number] {
  return typeof value === "string" && allowed.includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
