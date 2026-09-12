import type { DeduplicatedPaper, PaperRecord } from "../../../types/paper";
import type {
  SearchRequest,
  SearchResponse,
  SearchSource,
  SearchSourceError,
  SearchSourceState,
} from "../../../types/search";
import {
  type AnonymousSearchAttempt,
  type AnonymousSearchAttemptResult,
  type AnonymousSearchLimiter,
} from "../limits/anonymous-search";
import { SearchCache } from "../cache/search-cache";
import { deduplicatePapers } from "../../papers/deduplicate";
import { sortPapers } from "../../papers/sort";
import {
  searchArxiv,
  type ArxivSearchParams,
  type ArxivSearchResult,
} from "../sources/arxiv";
import {
  searchCrossref,
  type CrossrefSearchParams,
  type CrossrefSearchResult,
} from "../sources/crossref";
import {
  searchOpenAlex,
  type OpenAlexSearchParams,
  type OpenAlexSearchResult,
} from "../sources/openalex";

export type UnifiedSearchClients = {
  OpenAlex: (params: OpenAlexSearchParams) => Promise<OpenAlexSearchResult>;
  Crossref: (params: CrossrefSearchParams) => Promise<CrossrefSearchResult>;
  arXiv: (params: ArxivSearchParams) => Promise<ArxivSearchResult>;
};

export type UnifiedSearchOptions = {
  cache: SearchCache;
  anonymousLimiter: Pick<AnonymousSearchLimiter, "checkAndConsume">;
  clients?: Partial<UnifiedSearchClients>;
  currentYear?: () => number;
  sourceTimeoutMs?: number;
};

export type UnifiedSearchProgressEvent = {
  type: "initial" | "cached" | "source";
  source: SearchSource | null;
  response: SearchResponse;
};

export class AnonymousSearchLimitError extends Error {
  constructor(public readonly quota: AnonymousSearchAttemptResult) {
    super("Anonymous search daily limit reached");
    this.name = "AnonymousSearchLimitError";
  }
}

const defaultClients: UnifiedSearchClients = {
  OpenAlex: searchOpenAlex,
  Crossref: searchCrossref,
  arXiv: searchArxiv,
};

const allSources: SearchSource[] = ["OpenAlex", "Crossref", "arXiv"];
const SEARCH_PAGE_SIZE = 20;
// The first-version clients query metadata only; no source is a full-text client yet.
const fulltextSupportedSources = new Set<SearchSource>();
const unsupportedFulltextMessage = "该来源不支持全文查询";

export class UnifiedSearchService {
  private readonly clients: UnifiedSearchClients;
  private readonly currentYear: () => number;
  private readonly sourceTimeoutMs: number;

  constructor(private readonly options: UnifiedSearchOptions) {
    this.clients = { ...defaultClients, ...options.clients };
    this.currentYear = options.currentYear ?? (() => new Date().getFullYear());
    this.sourceTimeoutMs = options.sourceTimeoutMs ?? 10_000;
    if (!Number.isFinite(this.sourceTimeoutMs) || this.sourceTimeoutMs <= 0) {
      throw new Error("Unified search source timeout must be positive");
    }
  }

  async search(
    request: SearchRequest,
    access: AnonymousSearchAttempt,
  ): Promise<SearchResponse> {
    let finalResponse: SearchResponse | null = null;
    for await (const event of this.searchProgressively(request, access)) {
      finalResponse = event.response;
    }

    if (!finalResponse) {
      throw new Error("Unified search did not produce a response");
    }
    return finalResponse;
  }

  async *searchProgressively(
    request: SearchRequest,
    access: AnonymousSearchAttempt,
  ): AsyncGenerator<UnifiedSearchProgressEvent> {
    const quota = await this.options.anonymousLimiter.checkAndConsume(access);
    if (!quota.allowed) {
      throw new AnonymousSearchLimitError(quota);
    }

    const cached = await this.options.cache.read(request);
    if (cached) {
      yield { type: "cached", source: null, response: cached };
      return;
    }

    const selectedSources = getSelectedSources(request.sources);
    const sourceStates = createInitialSourceStates(
      selectedSources,
      request.scope,
    );
    const pending = new Map<SearchSource, Promise<SourceOutcome>>();
    for (const source of selectedSources) {
      if (!supportsScope(source, request.scope)) {
        continue;
      }
      pending.set(
        source,
        this.searchSourceWithTimeout(source, request).then(
          (result) => ({ source, result }),
          (error: unknown) => ({ source, error }),
        ),
      );
    }

    const sourcePapers: PaperRecord[] = [];
    let hasSuccessfulSource = false;
    let successfulTotal = 0;

    yield {
      type: "initial",
      source: null,
      response: buildSearchResponse([], 0, request.page, sourceStates, false),
    };

    while (pending.size > 0) {
      const outcome = await Promise.race(pending.values());
      pending.delete(outcome.source);

      if ("result" in outcome) {
        sourceStates[outcome.source] = {
          status: "success",
          error: null,
        };
        sourcePapers.push(...outcome.result.papers);
        successfulTotal += outcome.result.total;
        hasSuccessfulSource = true;
      } else {
        const sourceError = toSearchSourceError(outcome.error);
        sourceStates[outcome.source] = {
          status: sourceError.code === "timeout" ? "timeout" : "error",
          error: sourceError,
        };
      }

      const response = buildSearchResponse(
        this.buildPapers(sourcePapers, request),
        successfulTotal,
        request.page,
        sourceStates,
        hasSuccessfulSource,
      );

      const allSelectedSourcesSucceeded = selectedSources.every(
        (selectedSource) => sourceStates[selectedSource].status === "success",
      );
      if (
        pending.size === 0 &&
        hasSuccessfulSource &&
        allSelectedSourcesSucceeded
      ) {
        await this.options.cache.write(request, response);
      }

      yield { type: "source", source: outcome.source, response };
    }
  }

  private async searchSource(
    source: SearchSource,
    request: SearchRequest,
  ): Promise<OpenAlexSearchResult | CrossrefSearchResult | ArxivSearchResult> {
    const year = toYearRange(request.year, this.currentYear());
    if (source === "OpenAlex") {
      return this.clients.OpenAlex({
        keyword: request.keyword,
        year,
        openAccessOnly:
          request.openAccess === "open-only" || request.scope === "fulltext",
        page: request.page,
      });
    }
    if (source === "Crossref") {
      return this.clients.Crossref({
        keyword: request.keyword,
        year,
        page: request.page,
      });
    }
    return this.clients.arXiv({
      keyword: request.keyword,
      year,
      page: request.page,
    });
  }

  private async searchSourceWithTimeout(
    source: SearchSource,
    request: SearchRequest,
  ): Promise<SourceSearchResult> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise<SourceSearchResult>((resolve, reject) => {
        timer = setTimeout(() => {
          reject(new UnifiedSearchTimeoutError(source));
        }, this.sourceTimeoutMs);
        this.searchSource(source, request).then(resolve, reject);
      });
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  private buildPapers(
    sourcePapers: readonly PaperRecord[],
    request: SearchRequest,
  ): DeduplicatedPaper[] {
    const merged = deduplicatePapers(sourcePapers);
    const requiresOpenAccess =
      request.openAccess === "open-only" || request.scope === "fulltext";
    const filtered = requiresOpenAccess
      ? merged.filter(
          (paper) =>
            paper.openAccessStatus === "open" &&
            typeof paper.pdfUrl === "string" &&
            paper.pdfUrl.trim().length > 0,
        )
      : merged;

    return sortSearchPapers(filtered, request, this.currentYear()).slice(
      0,
      SEARCH_PAGE_SIZE,
    );
  }
}

function sortSearchPapers(
  papers: readonly DeduplicatedPaper[],
  request: SearchRequest,
  referenceYear: number,
): DeduplicatedPaper[] {
  if (request.sort === "relevance") {
    return sortPapers(papers, request.keyword, {
      referenceYear,
    });
  }

  return papers
    .map((paper, index) => ({ paper, index }))
    .sort((left, right) => {
      const comparison =
        request.sort === "newest"
          ? compareDescending(left.paper.year, right.paper.year, -Infinity)
          : compareDescending(
              left.paper.citationCount,
              right.paper.citationCount,
              -1,
            );
      return comparison || left.index - right.index;
    })
    .map(({ paper }) => paper);
}

function compareDescending(
  left: number | null,
  right: number | null,
  missingValue: number,
): number {
  return compareNumbers(right ?? missingValue, left ?? missingValue);
}

function compareNumbers(left: number, right: number): number {
  return left === right ? 0 : left > right ? 1 : -1;
}

type SourceSearchResult =
  OpenAlexSearchResult | CrossrefSearchResult | ArxivSearchResult;

type SourceOutcome =
  | { source: SearchSource; result: SourceSearchResult }
  | { source: SearchSource; error: unknown };

class UnifiedSearchTimeoutError extends Error {
  constructor(source: SearchSource) {
    super(`${source} request timed out`);
    this.name = "UnifiedSearchTimeoutError";
  }
}

function getSelectedSources(sources: readonly SearchSource[]): SearchSource[] {
  const selected = new Set(sources);
  return allSources.filter((source) => selected.has(source));
}

function createInitialSourceStates(
  selectedSources: readonly SearchSource[],
  scope: SearchRequest["scope"],
): Record<SearchSource, SearchSourceState> {
  const selected = new Set(selectedSources);
  return Object.fromEntries(
    allSources.map((source) => [
      source,
      {
        status: selected.has(source)
          ? supportsScope(source, scope)
            ? "loading"
            : "error"
          : "idle",
        error:
          selected.has(source) && !supportsScope(source, scope)
            ? { code: "unsupported", message: unsupportedFulltextMessage }
            : null,
      },
    ]),
  ) as Record<SearchSource, SearchSourceState>;
}

function supportsScope(
  source: SearchSource,
  scope: SearchRequest["scope"],
): boolean {
  return scope !== "fulltext" || fulltextSupportedSources.has(source);
}

function buildSearchResponse(
  papers: DeduplicatedPaper[],
  successfulTotal: number,
  page: number,
  sources: Record<SearchSource, SearchSourceState>,
  hasSuccessfulSource: boolean,
): SearchResponse {
  return {
    papers,
    total: hasSuccessfulSource ? Math.max(papers.length, successfulTotal) : 0,
    page,
    pageSize: SEARCH_PAGE_SIZE,
    sources,
  };
}

function toYearRange(
  year: SearchRequest["year"],
  currentYear: number,
): { from: number; to: number } | undefined {
  if (year === "all") {
    return undefined;
  }
  return { from: currentYear - 4, to: currentYear };
}

function toSearchSourceError(error: unknown): SearchSourceError {
  const status = readStatus(error);
  const message = error instanceof Error ? error.message : "数据源请求失败";
  let code: SearchSourceError["code"] = "unknown";

  if (status === 429) {
    code = "rate_limited";
  } else if (status === 408 || /timeout|timed out/i.test(message)) {
    code = "timeout";
  } else if (
    (status !== undefined && status >= 500) ||
    /temporarily unavailable|service unavailable/i.test(message)
  ) {
    code = "unavailable";
  } else if (/invalid (?:response|xml)|returned an invalid/i.test(message)) {
    code = "invalid_response";
  }

  return { code, message };
}

function readStatus(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status;
  }
  return undefined;
}
