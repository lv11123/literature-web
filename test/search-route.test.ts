import { describe, expect, it, vi } from "vitest";
import type { SearchResponse } from "../src/types/search";
import {
  createSearchApiHandler,
  parseSearchRequest,
  SearchRequestValidationError,
  type SearchApiService,
} from "../src/app/api/search/route";
import { AnonymousSearchLimitError } from "../src/lib/server/search/unified-search";

function response(): SearchResponse {
  return {
    papers: [],
    total: 0,
    page: 1,
    pageSize: 20,
    sources: {
      OpenAlex: { status: "success", error: null },
      Crossref: { status: "success", error: null },
      arXiv: { status: "success", error: null },
    },
  };
}

function createService(
  search: SearchApiService["search"] = vi.fn().mockResolvedValue(response()),
): SearchApiService {
  return { search };
}

describe("search API route", () => {
  it("parses all confirmed search parameters and preserves the keyword", () => {
    const result = parseSearchRequest(
      "https://example.test/api/search?keyword=%20原始%20Language%20&scope=fulltext&sources=arXiv,OpenAlex&year=all&openAccess=open-only&sort=citations&page=3&pageSize=20",
    );

    expect(result).toEqual({
      keyword: " 原始 Language ",
      scope: "fulltext",
      sources: ["arXiv", "OpenAlex"],
      year: "all",
      openAccess: "open-only",
      sort: "citations",
      page: 3,
      pageSize: 20,
    });
  });

  it("uses confirmed defaults when optional search parameters are omitted", () => {
    expect(
      parseSearchRequest("https://example.test/api/search?keyword=paper"),
    ).toEqual({
      keyword: "paper",
      scope: "metadata",
      sources: ["OpenAlex", "Crossref", "arXiv"],
      year: "last-5-years",
      openAccess: "all",
      sort: "relevance",
      page: 1,
      pageSize: 20,
    });
  });

  it("calls the unified service and returns its unified response", async () => {
    const search = vi.fn().mockResolvedValue(response());
    const handler = createSearchApiHandler({
      service: createService(search),
      resolveAccess: () => ({
        isAuthenticated: true,
      }),
    });

    const result = await handler(
      new Request(
        "https://example.test/api/search?keyword=paper&sources=OpenAlex&page=2",
      ),
    );

    expect(result.status).toBe(200);
    await expect(result.json()).resolves.toEqual(response());
    expect(search).toHaveBeenCalledWith(
      {
        keyword: "paper",
        scope: "metadata",
        sources: ["OpenAlex"],
        year: "last-5-years",
        openAccess: "all",
        sort: "relevance",
        page: 2,
        pageSize: 20,
      },
      { isAuthenticated: true },
    );
  });

  it("returns newline-delimited progressive source events when requested", async () => {
    const progressiveResponse = response();
    const searchProgressively = vi.fn(async function* () {
      yield {
        type: "initial" as const,
        source: null,
        response: progressiveResponse,
      };
      yield {
        type: "source" as const,
        source: "OpenAlex" as const,
        response: {
          ...progressiveResponse,
          sources: {
            ...progressiveResponse.sources,
            OpenAlex: { status: "success" as const, error: null },
          },
        },
      };
    });
    const search = vi.fn();
    const handler = createSearchApiHandler({
      service: { search, searchProgressively },
      resolveAccess: () => ({ isAuthenticated: true }),
    });

    const result = await handler(
      new Request("https://example.test/api/search?keyword=paper", {
        headers: { Accept: "application/x-ndjson" },
      }),
    );

    expect(result.headers.get("content-type")).toContain(
      "application/x-ndjson",
    );
    const events = (await result.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ type: "initial" });
    expect(events[1]).toMatchObject({
      type: "source",
      source: "OpenAlex",
      response: { sources: { OpenAlex: { status: "success" } } },
    });
    expect(search).not.toHaveBeenCalled();
  });

  it("rejects invalid parameters without calling the service", async () => {
    const search = vi.fn();
    const handler = createSearchApiHandler({ service: createService(search) });
    const requests = [
      "https://example.test/api/search",
      "https://example.test/api/search?keyword=paper&page=0",
      "https://example.test/api/search?keyword=paper&pageSize=10",
      "https://example.test/api/search?keyword=paper&scope=translated",
      "https://example.test/api/search?keyword=paper&sources=CNKI",
      "https://example.test/api/search?keyword=paper&unexpected=value",
      `https://example.test/api/search?keyword=${"a".repeat(501)}`,
    ];

    for (const url of requests) {
      const result = await handler(new Request(url));
      expect(result.status).toBe(400);
      await expect(result.json()).resolves.toMatchObject({
        error: { code: "invalid_request" },
      });
    }
    expect(search).not.toHaveBeenCalled();
  });

  it("returns HTTP 429 for the unified service daily limit error", async () => {
    const search = vi.fn().mockRejectedValue(
      new AnonymousSearchLimitError({
        allowed: false,
        reason: "daily_limit_reached",
        count: 20,
        remaining: 0,
        resetAt: "2026-09-13T00:00:00.000Z",
      }),
    );
    const handler = createSearchApiHandler({ service: createService(search) });

    const result = await handler(
      new Request("https://example.test/api/search?keyword=paper"),
    );

    expect(result.status).toBe(429);
    await expect(result.json()).resolves.toEqual({
      error: {
        code: "daily_limit_reached",
        message: "匿名用户今日搜索次数已用完",
        resetAt: "2026-09-13T00:00:00.000Z",
      },
    });
  });

  it("exposes validation errors from the parser as a typed error", () => {
    expect(() => parseSearchRequest("https://example.test/api/search")).toThrow(
      SearchRequestValidationError,
    );
  });
});
