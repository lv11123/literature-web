import type {
  OpenAccessFilter,
  SearchScope,
  SearchSort,
  SearchSource,
  YearFilter,
} from "./search";

export type SavedSearch = {
  id: string;
  keyword: string;
  scope: SearchScope;
  sources: SearchSource[];
  year: YearFilter;
  openAccess: OpenAccessFilter;
  sort: SearchSort;
  createdAt: string;
  updatedAt: string;
};

export type SavedSearchInput = Omit<
  SavedSearch,
  "id" | "createdAt" | "updatedAt"
>;

export type SavedSearchResponse = {
  savedSearches: SavedSearch[];
};
