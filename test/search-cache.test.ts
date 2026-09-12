import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SearchRequest, SearchResponse } from "../src/types/search";
import {
  buildSearchCacheKey,
  InMemorySearchCacheStore,
  SearchCache,
  SEARCH_CACHE_TTL_MS,
  SupabaseSearchCacheStore,
  getSearchCacheTtlMs,
} from "../src/lib/server/cache/search-cache";

function request(overrides: Partial<SearchRequest> = {}): SearchRequest {
  return {
    keyword: "multimodal models",
    scope: "metadata",
    sources: ["OpenAlex", "Crossref", "arXiv"],
    year: "last-5-years",
    openAccess: "all",
    sort: "relevance",
    page: 1,
    pageSize: 20,
    ...overrides,
  };
}

function response(): SearchResponse {
  return {
    papers: [
      {
        title: "A paper",
        authors: ["Yuan Li"],
        abstract: "Abstract",
        year: 2024,
        venue: "Example Journal",
        identifier: "10.1000/example",
        citationCount: 2,
        sources: ["OpenAlex"],
        openAccessStatus: "open",
        pdfUrl: "https://example.org/paper.pdf",
        officialUrl: "https://doi.org/10.1000/example",
      },
    ],
    total: 1,
    page: 1,
    pageSize: 20,
    sources: {
      OpenAlex: { status: "success", error: null },
      Crossref: { status: "success", error: null },
      arXiv: { status: "success", error: null },
    },
  };
}

describe("search cache", () => {
  it("includes the original keyword and every required search condition", () => {
    const key = JSON.parse(
      buildSearchCacheKey(
        request({
          keyword: "  原始 Language  ",
          scope: "fulltext",
          sources: ["arXiv", "OpenAlex", "arXiv"],
          year: "all",
          openAccess: "open-only",
          sort: "citations",
          page: 3,
        }),
      ),
    );

    expect(key).toEqual({
      keyword: "  原始 Language  ",
      year: "all",
      sources: ["OpenAlex", "arXiv"],
      openAccess: "open-only",
      fulltext: true,
      sort: "citations",
      page: 3,
    });
  });

  it("treats different required conditions as different cache keys", () => {
    const base = request();
    const variants = [
      request({ keyword: "different" }),
      request({ year: "all" }),
      request({ sources: ["OpenAlex"] }),
      request({ openAccess: "open-only" }),
      request({ scope: "fulltext" }),
      request({ sort: "citations" }),
      request({ page: 2 }),
    ];

    const keys = new Set([
      buildSearchCacheKey(base),
      ...variants.map(buildSearchCacheKey),
    ]);

    expect(keys).toHaveLength(8);
  });

  it("writes and reads metadata without storing PDF content", async () => {
    let now = 1_000;
    const store = new InMemorySearchCacheStore();
    const cache = new SearchCache(store, { now: () => now });
    const value = response();

    await cache.write(request(), value);
    value.papers[0]!.authors[0] = "Changed after write";
    const cached = await cache.read(request());

    expect(cached?.papers[0]?.pdfUrl).toBe("https://example.org/paper.pdf");
    expect(cached?.papers[0]?.authors).toEqual(["Yuan Li"]);
    expect(cached?.papers[0]).not.toHaveProperty("pdfContent");
    expect(cached?.papers[0]).not.toHaveProperty("pdfFile");

    now += 1;
    expect(await cache.read(request())).not.toBeNull();
  });

  it("returns a cache miss after the entry expires", async () => {
    let now = 10_000;
    const cache = new SearchCache(new InMemorySearchCacheStore(), {
      now: () => now,
    });

    await cache.write(request(), response(), 1_000);
    now = 10_999;
    expect(await cache.read(request())).not.toBeNull();
    now = 11_000;
    expect(await cache.read(request())).toBeNull();
  });

  it("uses short TTL for metadata sources and a daily TTL for arXiv", () => {
    expect(getSearchCacheTtlMs(["OpenAlex"])).toBe(
      SEARCH_CACHE_TTL_MS.OpenAlex,
    );
    expect(getSearchCacheTtlMs(["arXiv"])).toBe(SEARCH_CACHE_TTL_MS.arXiv);
    expect(getSearchCacheTtlMs(["OpenAlex", "arXiv"])).toBe(
      SEARCH_CACHE_TTL_MS.OpenAlex,
    );
  });

  it("rejects non-positive custom TTL values", async () => {
    const cache = new SearchCache(new InMemorySearchCacheStore());

    await expect(cache.write(request(), response(), 0)).rejects.toThrow(
      "TTL must be positive",
    );
    await expect(cache.write(request(), response(), -1)).rejects.toThrow(
      "TTL must be positive",
    );
  });

  it("reads, writes and removes entries through the Supabase store", async () => {
    const storedRow = {
      cache_key: "cache-key",
      response: response(),
      created_at: "2026-09-13T00:00:00.000Z",
      expires_at: "2026-09-13T00:15:00.000Z",
    };
    const maybeSingle = vi.fn(async () => ({ data: storedRow, error: null }));
    const selectEq = vi.fn(() => ({ maybeSingle }));
    const select = vi.fn(() => ({ eq: selectEq }));
    const upsert = vi.fn(async () => ({ error: null }));
    const deleteEq = vi.fn(async () => ({ error: null }));
    const remove = vi.fn(() => ({ eq: deleteEq }));
    const from = vi.fn(() => ({ select, upsert, delete: remove }));
    const store = new SupabaseSearchCacheStore({
      from,
    } as unknown as SupabaseClient);

    await expect(store.read("cache-key", Date.now())).resolves.toEqual({
      key: storedRow.cache_key,
      response: storedRow.response,
      createdAt: Date.parse(storedRow.created_at),
      expiresAt: Date.parse(storedRow.expires_at),
    });
    await store.write({
      key: "cache-key",
      response: response(),
      createdAt: Date.parse(storedRow.created_at),
      expiresAt: Date.parse(storedRow.expires_at),
    });
    await store.remove("cache-key");

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ cache_key: "cache-key" }),
      { onConflict: "cache_key" },
    );
    expect(deleteEq).toHaveBeenCalledWith("cache_key", "cache-key");
  });
});
