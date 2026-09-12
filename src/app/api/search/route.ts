import type { SearchRequest, SearchResponse } from "../../../types/search";
import {
  AnonymousSearchLimitError,
  UnifiedSearchService,
  type UnifiedSearchProgressEvent,
} from "../../../lib/server/search/unified-search";
import {
  AnonymousSearchLimiter,
  InMemoryAnonymousSearchUsageStore,
  type AnonymousSearchAttempt,
} from "../../../lib/server/limits/anonymous-search";
import {
  SearchCache,
  SupabaseSearchCacheStore,
} from "../../../lib/server/cache/search-cache";
import { createSupabaseServerClient } from "../../../lib/server/supabase";
import {
  ArxivRequestScheduler,
  searchArxiv,
} from "../../../lib/server/sources/arxiv";
import { searchCrossref } from "../../../lib/server/sources/crossref";
import { searchOpenAlex } from "../../../lib/server/sources/openalex";
import { PersistentSourceRateLimiter } from "../../../lib/server/rate-limit/source-rate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALL_SOURCES = ["OpenAlex", "Crossref", "arXiv"] as const;
const MAX_KEYWORD_LENGTH = 500;
const ALLOWED_QUERY_PARAMETERS = new Set([
  "keyword",
  "scope",
  "sources",
  "year",
  "openAccess",
  "sort",
  "page",
  "pageSize",
]);

export type SearchApiErrorCode =
  "invalid_request" | "daily_limit_reached" | "internal_error";

export type SearchApiErrorResponse = {
  error: {
    code: SearchApiErrorCode;
    message: string;
    resetAt?: string | null;
  };
};

export type SearchApiService = Pick<UnifiedSearchService, "search"> &
  Partial<Pick<UnifiedSearchService, "searchProgressively">>;

export type SearchApiHandlerOptions = {
  service: SearchApiService;
  resolveAccess?: (
    request: Request,
  ) => AnonymousSearchAttempt | Promise<AnonymousSearchAttempt>;
};

export class SearchRequestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SearchRequestValidationError";
  }
}

export function parseSearchRequest(
  input: Request | URL | string,
): SearchRequest {
  const url =
    typeof input === "string"
      ? new URL(input)
      : input instanceof URL
        ? input
        : new URL(input.url);
  const unknownParameter = Array.from(url.searchParams.keys()).find(
    (name) => !ALLOWED_QUERY_PARAMETERS.has(name),
  );
  if (unknownParameter) {
    throw new SearchRequestValidationError(
      `Unsupported search parameter: ${unknownParameter}`,
    );
  }

  const keyword = url.searchParams.get("keyword");
  if (!keyword || keyword.trim().length === 0) {
    throw new SearchRequestValidationError("keyword is required");
  }
  if (keyword.length > MAX_KEYWORD_LENGTH) {
    throw new SearchRequestValidationError("keyword is too long");
  }

  const scope = readEnum(
    url.searchParams.get("scope") ?? "metadata",
    ["metadata", "fulltext"],
    "scope",
  );
  const year = readEnum(
    url.searchParams.get("year") ?? "last-5-years",
    ["last-5-years", "all"],
    "year",
  );
  const openAccess = readEnum(
    url.searchParams.get("openAccess") ?? "all",
    ["all", "open-only"],
    "openAccess",
  );
  const sort = readEnum(
    url.searchParams.get("sort") ?? "relevance",
    ["relevance", "newest", "citations"],
    "sort",
  );
  const sources = readSources(url.searchParams);
  const page = readPositiveInteger(url.searchParams.get("page") ?? "1", "page");
  const pageSize = readPositiveInteger(
    url.searchParams.get("pageSize") ?? "20",
    "pageSize",
  );
  if (pageSize !== 20) {
    throw new SearchRequestValidationError("pageSize must be 20");
  }

  return {
    keyword,
    scope,
    sources,
    year,
    openAccess,
    sort,
    page,
    pageSize: 20,
  };
}

export function createSearchApiHandler({
  service,
  resolveAccess = resolveAnonymousAccess,
}: SearchApiHandlerOptions) {
  return async function handleSearch(request: Request): Promise<Response> {
    let searchRequest: SearchRequest;
    try {
      searchRequest = parseSearchRequest(request);
    } catch (error) {
      return Response.json(toApiErrorResponse(error, "invalid_request"), {
        status: 400,
      });
    }

    try {
      const access = await resolveAccess(request);
      if (wantsProgressiveResponse(request) && service.searchProgressively) {
        return await createProgressiveSearchResponse(
          service.searchProgressively.bind(service),
          searchRequest,
          access,
        );
      }

      const response = await service.search(searchRequest, access);
      return Response.json(response satisfies SearchResponse);
    } catch (error) {
      if (error instanceof AnonymousSearchLimitError) {
        return Response.json(
          {
            error: {
              code: "daily_limit_reached",
              message: "匿名用户今日搜索次数已用完",
              resetAt: error.quota.resetAt,
            },
          } satisfies SearchApiErrorResponse,
          { status: 429 },
        );
      }

      return Response.json(toApiErrorResponse(error, "internal_error"), {
        status: 500,
      });
    }
  };
}

async function createProgressiveSearchResponse(
  searchProgressively: NonNullable<SearchApiService["searchProgressively"]>,
  searchRequest: SearchRequest,
  access: AnonymousSearchAttempt,
): Promise<Response> {
  const iterator = searchProgressively(searchRequest, access);
  let firstEvent: IteratorResult<UnifiedSearchProgressEvent>;

  try {
    firstEvent = await iterator.next();
  } catch (error) {
    return createSearchErrorResponse(error);
  }

  if (firstEvent.done || !firstEvent.value) {
    return createSearchErrorResponse(new Error("搜索服务没有返回结果"));
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(streamController) {
      void writeProgressiveEvents(
        iterator,
        firstEvent.value,
        encoder,
        streamController,
      );
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Cache-Control": "no-cache, no-transform",
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function writeProgressiveEvents(
  iterator: AsyncGenerator<UnifiedSearchProgressEvent>,
  firstEvent: UnifiedSearchProgressEvent,
  encoder: TextEncoder,
  streamController: ReadableStreamDefaultController<Uint8Array>,
): Promise<void> {
  try {
    streamController.enqueue(encoder.encode(`${JSON.stringify(firstEvent)}\n`));
    while (true) {
      const nextEvent = await iterator.next();
      if (nextEvent.done) {
        break;
      }
      streamController.enqueue(
        encoder.encode(`${JSON.stringify(nextEvent.value)}\n`),
      );
    }
  } catch (error) {
    streamController.enqueue(
      encoder.encode(
        `${JSON.stringify(toApiErrorResponse(error, "internal_error"))}\n`,
      ),
    );
  } finally {
    streamController.close();
  }
}

function wantsProgressiveResponse(request: Request): boolean {
  return (
    request.headers
      .get("accept")
      ?.split(",")
      .some((value) => value.trim().startsWith("application/x-ndjson")) ?? false
  );
}

function createSearchErrorResponse(error: unknown): Response {
  if (error instanceof AnonymousSearchLimitError) {
    return Response.json(
      {
        error: {
          code: "daily_limit_reached",
          message: "匿名用户今日搜索次数已用完",
          resetAt: error.quota.resetAt,
        },
      } satisfies SearchApiErrorResponse,
      { status: 429 },
    );
  }

  return Response.json(toApiErrorResponse(error, "internal_error"), {
    status: 500,
  });
}

let defaultService: UnifiedSearchService | null = null;

export async function GET(request: Request): Promise<Response> {
  try {
    return await createSearchApiHandler({
      service: getDefaultSearchService(),
    })(request);
  } catch {
    return Response.json(
      {
        error: {
          code: "internal_error",
          message: "搜索服务暂不可用",
        },
      } satisfies SearchApiErrorResponse,
      { status: 500 },
    );
  }
}

function getDefaultSearchService(): UnifiedSearchService {
  const supabase = createSupabaseServerClient();
  const sourceRateLimiter = new PersistentSourceRateLimiter({
    rpc: async (functionName, args) => await supabase.rpc(functionName, args),
  });
  const arxivScheduler = new ArxivRequestScheduler({ intervalMs: 0 });

  if (!defaultService) {
    defaultService = new UnifiedSearchService({
      cache: new SearchCache(new SupabaseSearchCacheStore(supabase)),
      anonymousLimiter: new AnonymousSearchLimiter(
        new InMemoryAnonymousSearchUsageStore(),
      ),
      clients: {
        OpenAlex: (params) =>
          sourceRateLimiter.schedule("OpenAlex", 1_000, () =>
            searchOpenAlex(params),
          ),
        Crossref: (params) =>
          sourceRateLimiter.schedule("Crossref", 1_000, () =>
            searchCrossref(params),
          ),
        arXiv: (params) =>
          sourceRateLimiter.schedule("arXiv", 3_000, () =>
            searchArxiv(params, fetch, arxivScheduler),
          ),
      },
    });
  }
  return defaultService;
}

function readSources(params: URLSearchParams): SearchRequest["sources"] {
  const rawValues = params.getAll("sources");
  if (rawValues.length === 0) {
    return [...ALL_SOURCES];
  }

  const values = Array.from(
    new Set(
      rawValues
        .flatMap((value) => value.split(","))
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  );
  if (values.length === 0) {
    throw new SearchRequestValidationError("sources must not be empty");
  }

  for (const value of values) {
    if (!ALL_SOURCES.includes(value as (typeof ALL_SOURCES)[number])) {
      throw new SearchRequestValidationError(`Unsupported source: ${value}`);
    }
  }
  return values as SearchRequest["sources"];
}

function readEnum<const T extends readonly string[]>(
  value: string,
  allowed: T,
  name: string,
): T[number] {
  if (!allowed.includes(value)) {
    throw new SearchRequestValidationError(`Invalid ${name}: ${value}`);
  }
  return value as T[number];
}

function readPositiveInteger(value: string, name: string): number {
  if (!/^\d+$/.test(value)) {
    throw new SearchRequestValidationError(
      `${name} must be a positive integer`,
    );
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new SearchRequestValidationError(
      `${name} must be a positive integer`,
    );
  }
  return parsed;
}

function resolveAnonymousAccess(request: Request): AnonymousSearchAttempt {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const clientIdentifier =
    forwardedFor?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip")?.trim() ??
    "unknown";
  return { isAuthenticated: false, clientIdentifier };
}

function toApiErrorResponse(
  error: unknown,
  code: "invalid_request" | "internal_error",
): SearchApiErrorResponse {
  return {
    error: {
      code,
      message:
        code === "invalid_request"
          ? error instanceof Error
            ? error.message
            : "请求参数无效"
          : "搜索服务暂不可用",
    },
  };
}
