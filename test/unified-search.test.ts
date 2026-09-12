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

function request(overrides: Partial<SearchRequest> = {}): SearchRequest {
  return {
    keyword: "search systems",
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

function paper(overrides: Partial<PaperRecord> = {}): PaperRecord {
  return {
    title: "Search Systems",
    authors: ["Yuan Li"],
    abstract: "A paper about search systems.",
    year: 2024,
    venue: "Example Journal",
    identifier: "10.1000/search",
    citationCount: 10,
    sources: ["OpenAlex"],
    openAccessStatus: "unknown",
    pdfUrl: null,
    officialUrl: "https://doi.org/10.1000/search",
    ...overrides,
  };
}

function sourceResult(papers: PaperRecord[]) {
  return { papers, total: papers.length, page: 1, pageSize: 20 as const };
}

function createLimiter() {
  return new AnonymousSearchLimiter(new InMemoryAnonymousSearchUsageStore(), {
    salt: "test-only-salt",
  });
}

function createCache() {
  return new SearchCache(new InMemorySearchCacheStore());
}

function createClients(
  overrides: Partial<UnifiedSearchClients> = {},
): UnifiedSearchClients {
  return {
    OpenAlex: vi.fn().mockResolvedValue(sourceResult([])),
    Crossref: vi.fn().mockResolvedValue(sourceResult([])),
    arXiv: vi.fn().mockResolvedValue(sourceResult([])),
    ...overrides,
  };
}

describe("unified search service", () => {
  it("calls selected sources, merges duplicates, filters open PDF results and sorts them", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(
        sourceResult([
          paper({
            identifier: "10.1000/shared",
            sources: ["OpenAlex"],
            openAccessStatus: "open",
            pdfUrl: "https://openalex.example/shared.pdf",
          }),
        ]),
      ),
      Crossref: vi.fn().mockResolvedValue(
        sourceResult([
          paper({
            title: "Shared from Crossref",
            identifier: "https://doi.org/10.1000/shared",
            sources: ["Crossref"],
            citationCount: 40,
          }),
        ]),
      ),
      arXiv: vi.fn().mockResolvedValue(
        sourceResult([
          paper({
            title: "Open arXiv paper",
            identifier: "arXiv:2401.00001",
            sources: ["arXiv"],
            openAccessStatus: "open",
            pdfUrl: "https://arxiv.org/pdf/2401.00001.pdf",
          }),
        ]),
      ),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
    });

    const result = await service.search(request({ openAccess: "open-only" }), {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.10",
    });

    expect(result.papers).toHaveLength(2);
    expect(result.papers.map((item) => item.identifier)).toContain(
      "10.1000/shared",
    );
    expect(result.papers[0]?.sourceRecords).toHaveLength(2);
    expect(result.sources).toEqual({
      OpenAlex: { status: "success", error: null },
      Crossref: { status: "success", error: null },
      arXiv: { status: "success", error: null },
    });
    expect(clients.OpenAlex).toHaveBeenCalledWith({
      keyword: "search systems",
      year: { from: 2022, to: 2026 },
      openAccessOnly: true,
      page: 1,
    });
    expect(clients.Crossref).toHaveBeenCalledWith({
      keyword: "search systems",
      year: { from: 2022, to: 2026 },
      page: 1,
    });
  });

  it("switches between comprehensive, newest and citation sorting", async () => {
    const sourcePapers = [
      paper({
        identifier: "10.1000/relevant",
        title: "Search Systems",
        year: 2020,
        citationCount: 1,
      }),
      paper({
        identifier: "10.1000/newest",
        title: "Recent Study",
        abstract: "A recent study.",
        year: 2025,
        citationCount: 2,
      }),
      paper({
        identifier: "10.1000/most-cited",
        title: "Cited Study",
        abstract: "A highly cited study.",
        year: 2022,
        citationCount: 100,
      }),
    ];
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(sourceResult(sourcePapers)),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
    });
    const access = {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.20",
    };

    const comprehensive = await service.search(
      request({ sources: ["OpenAlex"], sort: "relevance" }),
      access,
    );
    const newest = await service.search(
      request({ sources: ["OpenAlex"], sort: "newest" }),
      access,
    );
    const citations = await service.search(
      request({ sources: ["OpenAlex"], sort: "citations" }),
      access,
    );

    expect(comprehensive.papers.map((item) => item.identifier)).toEqual([
      "10.1000/relevant",
      "10.1000/most-cited",
      "10.1000/newest",
    ]);
    expect(newest.papers.map((item) => item.identifier)).toEqual([
      "10.1000/newest",
      "10.1000/most-cited",
      "10.1000/relevant",
    ]);
    expect(citations.papers.map((item) => item.identifier)).toEqual([
      "10.1000/most-cited",
      "10.1000/newest",
      "10.1000/relevant",
    ]);
  });

  it("keeps a unified response at the fixed page size", async () => {
    const sourcePapers = Array.from({ length: 25 }, (_, index) =>
      paper({
        identifier: `10.1000/page-${index + 1}`,
        officialUrl: null,
        title: `Page paper ${index + 1}`,
      }),
    );
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(sourceResult(sourcePapers)),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
    });

    const result = await service.search(request({ sources: ["OpenAlex"] }), {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.21",
    });

    expect(result.papers).toHaveLength(20);
    expect(result.total).toBe(25);
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(20);
  });

  it("does not report metadata-only sources as fulltext success", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(
        sourceResult([
          paper({
            identifier: "10.1000/open",
            openAccessStatus: "open",
            pdfUrl: "https://open.example/open.pdf",
          }),
          paper({
            identifier: "10.1000/closed",
            openAccessStatus: "closed",
            pdfUrl: null,
          }),
        ]),
      ),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
    });

    const result = await service.search(
      request({ scope: "fulltext", openAccess: "all" }),
      {
        isAuthenticated: false,
        clientIdentifier: "203.0.113.17",
      },
    );

    expect(clients.OpenAlex).not.toHaveBeenCalled();
    expect(clients.Crossref).not.toHaveBeenCalled();
    expect(clients.arXiv).not.toHaveBeenCalled();
    expect(result.papers).toHaveLength(0);
    expect(result.sources.OpenAlex).toEqual({
      status: "error",
      error: { code: "unsupported", message: "该来源不支持全文查询" },
    });
    expect(result.sources.Crossref).toEqual({
      status: "error",
      error: { code: "unsupported", message: "该来源不支持全文查询" },
    });
    expect(result.sources.arXiv).toEqual({
      status: "error",
      error: { code: "unsupported", message: "该来源不支持全文查询" },
    });
  });

  it("returns successful results when one source fails", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(sourceResult([paper()])),
      Crossref: vi.fn().mockRejectedValue({
        status: 429,
        message: "Crossref rate limited",
      }),
      arXiv: vi.fn().mockResolvedValue(sourceResult([])),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
    });

    const result = await service.search(request(), {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.11",
    });

    expect(result.papers).toHaveLength(1);
    expect(result.sources.Crossref).toEqual({
      status: "error",
      error: { code: "rate_limited", message: "数据源请求失败" },
    });
    expect(result.sources.OpenAlex).toEqual({ status: "success", error: null });
  });

  it("does not cache a response with a failed selected source", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(sourceResult([paper()])),
      Crossref: vi.fn().mockRejectedValue(new Error("Crossref unavailable")),
      arXiv: vi.fn().mockResolvedValue(sourceResult([])),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
    });
    const access = {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.30",
    };

    await service.search(request(), access);
    await service.search(request(), access);

    expect(clients.OpenAlex).toHaveBeenCalledTimes(2);
    expect(clients.Crossref).toHaveBeenCalledTimes(2);
    expect(clients.arXiv).toHaveBeenCalledTimes(2);
  });

  it("uses the cache and does not call clients again for the same request", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(sourceResult([paper()])),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
    });
    const access = {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.12",
    };

    await service.search(request({ sources: ["OpenAlex"] }), access);
    const cached = await service.search(
      request({ sources: ["OpenAlex"] }),
      access,
    );

    expect(cached.papers).toHaveLength(1);
    expect(cached.papers[0]?.sourceRecords).toHaveLength(1);
    expect(clients.OpenAlex).toHaveBeenCalledOnce();
  });

  it("checks the anonymous limit before using the cache", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(sourceResult([paper()])),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: new AnonymousSearchLimiter(
        new InMemoryAnonymousSearchUsageStore(),
        { salt: "test-only-salt", dailyLimit: 1 },
      ),
      clients,
      currentYear: () => 2026,
    });
    const access = {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.13",
    };

    await service.search(request({ sources: ["OpenAlex"] }), access);
    await expect(
      service.search(request({ sources: ["OpenAlex"] }), access),
    ).rejects.toBeInstanceOf(AnonymousSearchLimitError);
    expect(clients.OpenAlex).toHaveBeenCalledOnce();
  });

  it("does not apply the anonymous limit to authenticated users", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(sourceResult([paper()])),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
    });

    const result = await service.search(request({ sources: ["OpenAlex"] }), {
      isAuthenticated: true,
    });

    expect(result.papers).toHaveLength(1);
    expect(clients.OpenAlex).toHaveBeenCalledOnce();
  });

  it("does not cache a response when every source fails", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockRejectedValue(new Error("down")),
      Crossref: vi.fn().mockRejectedValue(new Error("down")),
      arXiv: vi.fn().mockRejectedValue(new Error("down")),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
    });
    const access = {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.14",
    };

    const first = await service.search(request(), access);
    const second = await service.search(request(), access);

    expect(first.papers).toHaveLength(0);
    expect(second.papers).toHaveLength(0);
    expect(clients.OpenAlex).toHaveBeenCalledTimes(2);
    expect(first.sources.OpenAlex.status).toBe("error");
  });

  it("yields loading first and then each source result as it completes", async () => {
    let resolveCrossref!: (value: ReturnType<typeof sourceResult>) => void;
    let resolveArxiv!: (value: ReturnType<typeof sourceResult>) => void;
    const clients = createClients({
      OpenAlex: vi.fn().mockResolvedValue(sourceResult([paper()])),
      Crossref: vi.fn().mockReturnValue(
        new Promise((resolve) => {
          resolveCrossref = resolve;
        }),
      ),
      arXiv: vi.fn().mockReturnValue(
        new Promise((resolve) => {
          resolveArxiv = resolve;
        }),
      ),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
    });
    const iterator = service.searchProgressively(request(), {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.15",
    });

    const initial = await iterator.next();
    expect(initial.value.type).toBe("initial");
    expect(initial.value.response.sources).toEqual({
      OpenAlex: { status: "loading", error: null },
      Crossref: { status: "loading", error: null },
      arXiv: { status: "loading", error: null },
    });

    const openAlex = await iterator.next();
    expect(openAlex.value.source).toBe("OpenAlex");
    expect(openAlex.value.response.papers).toHaveLength(1);
    expect(openAlex.value.response.sources.OpenAlex.status).toBe("success");

    resolveCrossref(sourceResult([]));
    const crossref = await iterator.next();
    expect(crossref.value.source).toBe("Crossref");
    expect(crossref.value.response.sources.Crossref.status).toBe("success");
    expect(crossref.value.response.papers).toHaveLength(1);

    resolveArxiv(sourceResult([]));
    const arxiv = await iterator.next();
    expect(arxiv.value.source).toBe("arXiv");
    expect(arxiv.value.response.sources.arXiv.status).toBe("success");
    expect(arxiv.done).toBe(false);
    await expect(iterator.next()).resolves.toMatchObject({ done: true });
  });

  it("reports timeout separately and continues with other sources", async () => {
    const clients = createClients({
      OpenAlex: vi.fn().mockReturnValue(new Promise(() => undefined)),
      Crossref: vi.fn().mockResolvedValue(sourceResult([paper()])),
      arXiv: vi.fn().mockRejectedValue(new Error("malformed response")),
    });
    const service = new UnifiedSearchService({
      cache: createCache(),
      anonymousLimiter: createLimiter(),
      clients,
      currentYear: () => 2026,
      sourceTimeoutMs: 5,
    });
    const events = [];
    for await (const event of service.searchProgressively(request(), {
      isAuthenticated: false,
      clientIdentifier: "203.0.113.16",
    })) {
      events.push(event);
    }

    const final = events.at(-1)!.response;
    expect(final.papers).toHaveLength(1);
    expect(final.sources).toEqual({
      OpenAlex: {
        status: "timeout",
        error: { code: "timeout", message: "OpenAlex request timed out" },
      },
      Crossref: { status: "success", error: null },
      arXiv: {
        status: "error",
        error: { code: "unknown", message: "malformed response" },
      },
    });
  });

  it("rejects an invalid source timeout configuration", () => {
    expect(
      () =>
        new UnifiedSearchService({
          cache: createCache(),
          anonymousLimiter: createLimiter(),
          sourceTimeoutMs: 0,
        }),
    ).toThrow("source timeout must be positive");
  });
});
