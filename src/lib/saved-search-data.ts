import type { SavedSearch } from "../types/saved-search";

export type SavedSearchRow = {
  id: string;
  keyword: string;
  scope: SavedSearch["scope"];
  sources: SavedSearch["sources"];
  year_filter: SavedSearch["year"];
  open_access_filter: SavedSearch["openAccess"];
  sort: SavedSearch["sort"];
  created_at: string;
  updated_at: string;
};

export function buildSavedSearch(row: SavedSearchRow): SavedSearch {
  return {
    id: row.id,
    keyword: row.keyword,
    scope: row.scope,
    sources: row.sources,
    year: row.year_filter,
    openAccess: row.open_access_filter,
    sort: row.sort,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const SAVED_SEARCH_SELECT =
  "id, keyword, scope, sources, year_filter, open_access_filter, sort, created_at, updated_at";
