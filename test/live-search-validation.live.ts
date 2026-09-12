import { writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  createSearchApiHandler,
  type SearchApiService,
} from "../src/app/api/search/route";
import { searchArxiv, buildArxivUrl } from "../src/lib/server/sources/arxiv";
import {
  buildCrossrefUrl,
  searchCrossref,
} from "../src/lib/server/sources/crossref";
import {
  buildOpenAlexUrl,
  searchOpenAlex,
} from "../src/lib/server/sources/openalex";
import {
  InMemorySearchCacheStore,
  SearchCache,
} from "../src/lib/server/cache/search-cache";
import {
  AnonymousSearchLimiter,
  InMemoryAnonymousSearchUsageStore,
} from "../src/lib/server/limits/anonymous-search";
import { UnifiedSearchService } from "../src/lib/server/search/unified-search";
import { buildExternalSearchUrl } from "../src/lib/external-search";
import type { SearchResponse, SearchSource } from "../src/types/search";

const resultPath = path.join(process.cwd(), "LIVE-SEARCH-VALIDATION.md");
const keyword = "large language model";
const currentYear = 2026;
const yearRange = { from: currentYear - 4, to: currentYear };
const startedAt = new Date().toISOString();

type ValidationResult = {
  status: "success" | "failed";
  finishedAt: string;
  keyword: string;
  yearRange: string;
  requests: Record<SearchSource, number>;
  events: number;
  sourceStates: Record<string, string>;
  resultCount: number;
  duplicateGroups: number;
  openPdfCount: number;
  arxivOpenPdfCount: number;
  crossrefUnconfirmedPdfCount: number;
  page: number;
  pageSize: number;
  pageTwoParameters: string;
  officialEntrances: string[];
  error?: string;
};

let validationResult: ValidationResult = {
  status: "failed",
  finishedAt: startedAt,
  keyword,
  yearRange: `${yearRange.from}-${yearRange.to}`,
  requests: { OpenAlex: 0, Crossref: 0, arXiv: 0 },
  events: 0,
  sourceStates: {},
  resultCount: 0,
  duplicateGroups: 0,
  openPdfCount: 0,
  arxivOpenPdfCount: 0,
  crossrefUnconfirmedPdfCount: 0,
  page: 0,
  pageSize: 0,
  pageTwoParameters: "未完成",
  officialEntrances: [],
};

afterAll(async () => {
  const lines = [
    "# 真实低频搜索验证",
    "",
    `- 验证时间（UTC）：${validationResult.finishedAt}`,
    `- 关键词：${validationResult.keyword}`,
    `- 近五年范围：${validationResult.yearRange}`,
    `- 结果：${validationResult.status === "success" ? "成功" : "失败"}`,
    `- 实际 API 请求次数：OpenAlex ${validationResult.requests.OpenAlex} 次；Crossref ${validationResult.requests.Crossref} 次；arXiv ${validationResult.requests.arXiv} 次。`,
    `- 渐进返回事件数：${validationResult.events}`,
    `- 来源最终状态：${formatSourceStates(validationResult.sourceStates)}`,
    `- 最终结果数：${validationResult.resultCount}`,
    `- 检测到的跨来源合并组：${validationResult.duplicateGroups}`,
    `- 开放 PDF 结果数：${validationResult.openPdfCount}`,
    `- arXiv 开放 PDF 结果数：${validationResult.arxivOpenPdfCount}`,
    `- Crossref 未确认开放却带 PDF 的记录数：${validationResult.crossrefUnconfirmedPdfCount}`,
    `- 响应分页：第 ${validationResult.page} 页，每页 ${validationResult.pageSize} 条。`,
    `- 第二页分页参数验证：${validationResult.pageTwoParameters}`,
    `- 官网入口验证：${validationResult.officialEntrances.join("、") || "未完成"}`,
  ];

  if (validationResult.error) {
    lines.push(`- 失败原因：${validationResult.error}`);
  }

  lines.push(
    "- 访问边界：每个官方 API 最多请求一次；未下载、保存或代理 PDF，未记录 API Key、请求 URL、响应原文或邮箱。",
    "- 说明：官网入口只验证官方主机和关键词编码，不访问付费数据库结果页。",
    "",
  );

  await writeFile(resultPath, `${lines.join("\n")}\n`, "utf8");
});

describe("real low-frequency search validation", () => {
  it("runs one real request per source through the search handler", async () => {
    const requests: Record<SearchSource, number> = {
      OpenAlex: 0,
      Crossref: 0,
      arXiv: 0,
    };
    const clients: SearchApiService = createLiveSearchService(requests);

    try {
      const response = await createSearchApiHandler({
        service: clients,
        resolveAccess: () => ({ isAuthenticated: true }),
      })(
        new Request(
          `https://example.test/api/search?keyword=${encodeURIComponent(keyword)}&year=last-5-years&page=1&pageSize=20`,
          { headers: { Accept: "application/x-ndjson" } },
        ),
      );

      expect(response.status).toBe(200);
      const events = parseEvents(await response.text());
      const sourceEvents = events.filter((event) => event.type === "source");
      const finalResponse = sourceEvents.at(-1)?.response;

      expect(finalResponse).toBeDefined();
      expect(requests).toEqual({ OpenAlex: 1, Crossref: 1, arXiv: 1 });
      expect(sourceEvents).toHaveLength(3);
      expect(finalResponse?.page).toBe(1);
      expect(finalResponse?.pageSize).toBe(20);

      const responseValue = finalResponse as SearchResponse;
      const sourceStates = Object.fromEntries(
        Object.entries(responseValue.sources).map(([source, state]) => [
          source,
          state.status,
        ]),
      );
      const duplicateGroups = responseValue.papers.filter(
        (paper) => (paper.sourceRecords?.length ?? 0) > 1,
      ).length;
      const openPdfCount = responseValue.papers.filter(
        (paper) => paper.openAccessStatus === "open" && paper.pdfUrl !== null,
      ).length;
      const arxivOpenPdfCount = responseValue.papers.filter(
        (paper) =>
          paper.sourceRecords?.some(
            (record) =>
              record.sources.includes("arXiv") &&
              record.openAccessStatus === "open" &&
              record.pdfUrl !== null,
          ) ?? false,
      ).length;
      const crossrefUnconfirmedPdfCount = responseValue.papers
        .flatMap((paper) => paper.sourceRecords ?? [])
        .filter(
          (record) =>
            record.sources.includes("Crossref") &&
            record.openAccessStatus !== "open" &&
            record.pdfUrl !== null,
        ).length;

      const pageTwoParameters = validatePageTwoParameters();
      const officialEntrances = validateOfficialEntrances();
      validationResult = {
        ...validationResult,
        finishedAt: new Date().toISOString(),
        requests,
        events: events.length,
        sourceStates,
        resultCount: responseValue.papers.length,
        duplicateGroups,
        openPdfCount,
        arxivOpenPdfCount,
        crossrefUnconfirmedPdfCount,
        page: responseValue.page,
        pageSize: responseValue.pageSize,
        pageTwoParameters,
        officialEntrances,
      };

      expect(Object.values(sourceStates)).toEqual([
        "success",
        "success",
        "success",
      ]);
      expect(crossrefUnconfirmedPdfCount).toBe(0);

      validationResult = {
        ...validationResult,
        status: "success",
        finishedAt: new Date().toISOString(),
        requests,
        events: events.length,
        sourceStates,
        resultCount: responseValue.papers.length,
        duplicateGroups,
        openPdfCount,
        arxivOpenPdfCount,
        page: responseValue.page,
        pageSize: responseValue.pageSize,
        pageTwoParameters,
        officialEntrances,
      };
    } catch (error) {
      validationResult = {
        ...validationResult,
        finishedAt: new Date().toISOString(),
        requests,
        error: sanitizeError(error),
      };
      throw error;
    }
  }, 60_000);
});

function createLiveSearchService(
  requests: Record<SearchSource, number>,
): SearchApiService {
  return new UnifiedSearchService({
    cache: new SearchCache(new InMemorySearchCacheStore()),
    anonymousLimiter: new AnonymousSearchLimiter(
      new InMemoryAnonymousSearchUsageStore(),
      { salt: "live-validation-only" },
    ),
    currentYear: () => currentYear,
    sourceTimeoutMs: 30_000,
    clients: {
      OpenAlex: (params) => {
        requests.OpenAlex += 1;
        return searchOpenAlex(params);
      },
      Crossref: (params) => {
        requests.Crossref += 1;
        return searchCrossref(params);
      },
      arXiv: (params) => {
        requests.arXiv += 1;
        return searchArxiv(params);
      },
    },
  });
}

function validatePageTwoParameters(): string {
  const openAlex = new URL(
    buildOpenAlexUrl({ keyword, year: yearRange, page: 2 }),
  );
  const crossref = new URL(
    buildCrossrefUrl({ keyword, year: yearRange, page: 2 }),
  );
  const arxiv = new URL(buildArxivUrl({ keyword, year: yearRange, page: 2 }));

  expect(openAlex.searchParams.get("page")).toBe("2");
  expect(crossref.searchParams.get("offset")).toBe("20");
  expect(arxiv.searchParams.get("start")).toBe("20");
  return "OpenAlex page=2；Crossref offset=20；arXiv start=20";
}

function validateOfficialEntrances(): string[] {
  const expectedHosts = {
    cnki: "kns.cnki.net",
    wanfang: "s.wanfangdata.com.cn",
    springer: "link.springer.com",
    "ieee-xplore": "ieeexplore.ieee.org",
  } as const;

  return Object.entries(expectedHosts).map(([source, host]) => {
    const url = new URL(
      buildExternalSearchUrl(
        source as "cnki" | "wanfang" | "springer" | "ieee-xplore",
        keyword,
      ),
    );
    expect(url.hostname).toBe(host);
    expect(url.toString()).toContain(encodeURIComponent(keyword));
    return source;
  });
}

function parseEvents(value: string): Array<{
  type: string;
  response: SearchResponse;
}> {
  return value
    .trim()
    .split("\n")
    .filter(Boolean)
    .map(
      (line) =>
        JSON.parse(line) as {
          type: string;
          response: SearchResponse;
        },
    );
}

function formatSourceStates(states: Record<string, string>): string {
  return Object.entries(states)
    .map(([source, state]) => `${source}=${state}`)
    .join("；");
}

function sanitizeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message
      .replace(/https?:\/\/\S+/g, "[url]")
      .replace(/mailto:[^ )]+/gi, "mailto:[redacted]");
  }
  return "未知错误";
}
