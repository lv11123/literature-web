import { describe, expect, it, vi } from "vitest";
import type { PaperRecord } from "../src/types/paper";
import type { SearchRequest } from "../src/types/search";
import {
  InMemorySearchCacheStore,
  SearchCache,
} from "../src/lib/server/cache/search-cache";
import {
  AnonymousSearchLimitError,
  UnifiedSearchService,
  type UnifiedSearchClients,
} from "../src/lib/server/search/unified-search";
import {
  AnonymousSearchLimiter,
  InMemoryAnonymousSearchUsageStore,
} from "../src/lib/server/limits/anonymous-search";

function request(keyword: string): SearchRequest {
  return {
    keyword,
    scope: "metadata",
    sources: ["OpenAlex", "Crossref", "arXiv"],
    year: "last-5-years",
    openAccess: "all",
    sort: "relevance",
    page: 1,
    pageSize: 20,
  };
}

function sourceResult(keyword: string) {
  const paper: PaperRecord = {
    title: keyword,
    authors: [],
    abstract: null,
    year: 2024,
    venue: null,
    identifier: `10.1000/${keyword}`,
    citationCount: null,
    sources: ["OpenAlex"],
    openAccessStatus: "unknown",
    pdfUrl: null,
    officialUrl: "https://example.test/paper",
  };

  return { papers: [paper], total: 1, page: 1, pageSize: 20 as const };
}

function createService(clients: UnifiedSearchClients) {
  return new UnifiedSearchService({
    cache: new SearchCache(new InMemorySearchCacheStore()),
    anonymousLimiter: new AnonymousSearchLimiter(
      new InMemoryAnonymousSearchUsageStore(),
      { salt: "simulation-only-salt" },
    ),
    clients,
    sourceTimeoutMs: 25,
  });
}

describe("small-scale search simulation", () => {
  it("handles 20 users with 20 unique searches without external requests beyond the upper bound", async () => {
    const clients: UnifiedSearchClients = {
      OpenAlex: vi
        .fn()
        .mockImplementation(async ({ keyword }) => sourceResult(keyword)),
      Crossref: vi
        .fn()
        .mockImplementation(async ({ keyword }) => sourceResult(keyword)),
      arXiv: vi
        .fn()
        .mockImplementation(async ({ keyword }) => sourceResult(keyword)),
    };
    const service = createService(clients);
    const attempts = Array.from({ length: 20 }, (_, userIndex) =>
      Array.from({ length: 20 }, (_, searchIndex) => ({
        request: request(`simulation-${userIndex}-${searchIndex}`),
        access: {
          isAuthenticated: false,
          clientIdentifier: `simulation-user-${userIndex}`,
        },
      })),
    ).flat();

    const responses = await Promise.all(
      attempts.map(({ request: searchRequest, access }) =>
        service.search(searchRequest, access),
      ),
    );

    expect(responses).toHaveLength(400);
    expect(responses.every((response) => response.papers.length === 1)).toBe(
      true,
    );
    expect(clients.OpenAlex).toHaveBeenCalledTimes(400);
    expect(clients.Crossref).toHaveBeenCalledTimes(400);
    expect(clients.arXiv).toHaveBeenCalledTimes(400);
  });

  it("uses the cache for repeated searches and rejects each anonymous user's 21st search", async () => {
    const clients: UnifiedSearchClients = {
      OpenAlex: vi.fn().mockResolvedValue(sourceResult("cached")),
      Crossref: vi.fn().mockResolvedValue({
        papers: [],
        total: 0,
        page: 1,
        pageSize: 20 as const,
      }),
      arXiv: vi.fn().mockResolvedValue({
        papers: [],
        total: 0,
        page: 1,
        pageSize: 20 as const,
      }),
    };
    const service = createService(clients);
    const access = {
      isAuthenticated: false,
      clientIdentifier: "cache-simulation-user",
    };

    for (let index = 0; index < 20; index += 1) {
      await service.search(request("cached"), access);
    }

    await expect(
      service.search(request("cached"), access),
    ).rejects.toBeInstanceOf(AnonymousSearchLimitError);
    expect(clients.OpenAlex).toHaveBeenCalledOnce();
    expect(clients.Crossref).toHaveBeenCalledOnce();
    expect(clients.arXiv).toHaveBeenCalledOnce();
  });

  it("returns other sources when one source times out", async () => {
    const clients: UnifiedSearchClients = {
      OpenAlex: vi.fn().mockReturnValue(new Promise(() => undefined)),
      Crossref: vi.fn().mockResolvedValue({
        papers: [],
        total: 0,
        page: 1,
        pageSize: 20 as const,
      }),
      arXiv: vi.fn().mockResolvedValue({
        papers: [],
        total: 0,
        page: 1,
        pageSize: 20 as const,
      }),
    };
    const service = createService(clients);

    const response = await service.search(request("timeout"), {
      isAuthenticated: false,
      clientIdentifier: "timeout-simulation-user",
    });

    expect(response.sources.OpenAlex.status).toBe("timeout");
    expect(response.sources.Crossref.status).toBe("success");
    expect(response.sources.arXiv.status).toBe("success");
  });
});
