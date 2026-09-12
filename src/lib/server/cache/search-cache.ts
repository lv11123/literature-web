import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  OpenAccessFilter,
  SearchRequest,
  SearchResponse,
  SearchSort,
  SearchSource,
  YearFilter,
} from "../../../types/search";

export const SEARCH_CACHE_TTL_MS = {
  default: 15 * 60 * 1000,
  OpenAlex: 15 * 60 * 1000,
  Crossref: 15 * 60 * 1000,
  arXiv: 24 * 60 * 60 * 1000,
} as const;

export type SearchCacheKeyParts = {
  keyword: string;
  year: YearFilter;
  sources: SearchSource[];
  openAccess: OpenAccessFilter;
  fulltext: boolean;
  sort: SearchSort;
  page: number;
};

export type SearchCacheEntry = {
  key: string;
  response: SearchResponse;
  createdAt: number;
  expiresAt: number;
};

export interface SearchCacheStore {
  read(key: string, now: number): Promise<SearchCacheEntry | null>;
  write(entry: SearchCacheEntry): Promise<void>;
  remove(key: string): Promise<void>;
}

export class SupabaseSearchCacheStore implements SearchCacheStore {
  constructor(private readonly client: SupabaseClient) {}

  async read(key: string, now: number): Promise<SearchCacheEntry | null> {
    void now;
    const { data, error } = await this.client
      .from("search_cache")
      .select("cache_key, response, created_at, expires_at")
      .eq("cache_key", key)
      .maybeSingle();

    if (error) {
      throw new Error(`Search cache read failed: ${error.message}`);
    }
    if (!isRecord(data)) {
      return null;
    }

    const createdAt = parseTimestamp(data.created_at);
    const expiresAt = parseTimestamp(data.expires_at);
    if (
      typeof data.cache_key !== "string" ||
      createdAt === null ||
      expiresAt === null
    ) {
      throw new Error("Search cache returned an invalid entry");
    }

    return {
      key: data.cache_key,
      response: data.response as SearchResponse,
      createdAt,
      expiresAt,
    };
  }

  async write(entry: SearchCacheEntry): Promise<void> {
    const { error } = await this.client.from("search_cache").upsert(
      {
        cache_key: entry.key,
        response: entry.response,
        created_at: new Date(entry.createdAt).toISOString(),
        expires_at: new Date(entry.expiresAt).toISOString(),
      },
      { onConflict: "cache_key" },
    );

    if (error) {
      throw new Error(`Search cache write failed: ${error.message}`);
    }
  }

  async remove(key: string): Promise<void> {
    const { error } = await this.client
      .from("search_cache")
      .delete()
      .eq("cache_key", key);

    if (error) {
      throw new Error(`Search cache removal failed: ${error.message}`);
    }
  }
}

export function buildSearchCacheKey(request: SearchRequest): string {
  const parts: SearchCacheKeyParts = {
    keyword: request.keyword,
    year: request.year,
    sources: Array.from(new Set(request.sources)).sort(),
    openAccess: request.openAccess,
    fulltext: request.scope === "fulltext",
    sort: request.sort,
    page: request.page,
  };

  return JSON.stringify(parts);
}

export function getSearchCacheTtlMs(sources: readonly SearchSource[]): number {
  if (sources.length === 0) {
    return SEARCH_CACHE_TTL_MS.default;
  }

  return Math.min(
    ...sources.map(
      (source) => SEARCH_CACHE_TTL_MS[source] ?? SEARCH_CACHE_TTL_MS.default,
    ),
  );
}

export type SearchCacheOptions = {
  now?: () => number;
};

export class SearchCache {
  private readonly now: () => number;

  constructor(
    private readonly store: SearchCacheStore,
    options: SearchCacheOptions = {},
  ) {
    this.now = options.now ?? (() => Date.now());
  }

  async read(request: SearchRequest): Promise<SearchResponse | null> {
    const key = buildSearchCacheKey(request);
    const now = this.now();
    const entry = await this.store.read(key, now);

    if (!entry || entry.expiresAt <= now) {
      if (entry) {
        await this.store.remove(key);
      }
      return null;
    }

    return cloneSearchResponse(entry.response);
  }

  async write(
    request: SearchRequest,
    response: SearchResponse,
    ttlMs = getSearchCacheTtlMs(request.sources),
  ): Promise<void> {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
      throw new Error("Search cache TTL must be positive");
    }

    const now = this.now();
    await this.store.write({
      key: buildSearchCacheKey(request),
      response: cloneSearchResponse(response),
      createdAt: now,
      expiresAt: now + ttlMs,
    });
  }
}

export class InMemorySearchCacheStore implements SearchCacheStore {
  private readonly entries = new Map<string, SearchCacheEntry>();

  async read(key: string, now: number): Promise<SearchCacheEntry | null> {
    const entry = this.entries.get(key);
    if (!entry || entry.expiresAt <= now) {
      if (entry) {
        this.entries.delete(key);
      }
      return null;
    }

    return cloneCacheEntry(entry);
  }

  async write(entry: SearchCacheEntry): Promise<void> {
    this.entries.set(entry.key, cloneCacheEntry(entry));
  }

  async remove(key: string): Promise<void> {
    this.entries.delete(key);
  }
}

function cloneCacheEntry(entry: SearchCacheEntry): SearchCacheEntry {
  return {
    ...entry,
    response: cloneSearchResponse(entry.response),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value !== "string") {
    return null;
  }

  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function cloneSearchResponse(response: SearchResponse): SearchResponse {
  return {
    ...response,
    papers: response.papers.map((paper) => ({
      ...paper,
      authors: [...paper.authors],
      sources: [...paper.sources],
      sourceRecords: paper.sourceRecords?.map((record) => ({
        ...record,
        authors: [...record.authors],
        sources: [...record.sources],
      })),
    })),
    sources: Object.fromEntries(
      Object.entries(response.sources).map(([source, state]) => [
        source,
        {
          ...state,
          error: state.error ? { ...state.error } : null,
        },
      ]),
    ) as SearchResponse["sources"],
  };
}
