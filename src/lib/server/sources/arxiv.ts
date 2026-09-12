import { XMLParser, XMLValidator } from "fast-xml-parser";
import { resolveOpenAccess } from "../../papers/open-access";
import type { PaperRecord } from "@/types/paper";

const ARXIV_API_URL = "https://export.arxiv.org/api/query";
const ARXIV_PAGE_SIZE = 20 as const;
export const ARXIV_REQUEST_INTERVAL_MS = 3_000;

const ARXIV_SCHEDULER_KEY = "__literature_web_arxiv_scheduler__";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  trimValues: true,
});

export type ArxivYearRange = {
  from: number;
  to: number;
};

export type ArxivSearchParams = {
  keyword: string;
  year?: ArxivYearRange;
  page: number;
};

export type ArxivSearchResult = {
  papers: PaperRecord[];
  total: number;
  page: number;
  pageSize: typeof ARXIV_PAGE_SIZE;
};

export type ArxivFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<ArxivFetchResponse>;

export type ArxivFetchResponse = {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
};

export type ArxivSchedulerOptions = {
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  intervalMs?: number;
};

export type ArxivScheduledTask<T> = () => Promise<T>;

export class ArxivRequestScheduler {
  private queueTail: Promise<void> = Promise.resolve();
  private nextAllowedAt = 0;
  private readonly now: () => number;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly intervalMs: number;

  constructor(options: ArxivSchedulerOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.sleep = options.sleep ?? sleep;
    this.intervalMs = options.intervalMs ?? ARXIV_REQUEST_INTERVAL_MS;

    if (!Number.isFinite(this.intervalMs) || this.intervalMs < 0) {
      throw new ArxivClientError(
        "arXiv scheduler interval must be non-negative",
      );
    }
  }

  schedule<T>(task: ArxivScheduledTask<T>): Promise<T> {
    const run = this.queueTail.then(async () => {
      const waitUntil = Math.max(this.now(), this.nextAllowedAt);
      const waitMilliseconds = waitUntil - this.now();
      if (waitMilliseconds > 0) {
        await this.sleep(waitMilliseconds);
      }

      this.nextAllowedAt = Math.max(this.now(), waitUntil) + this.intervalMs;
      return task();
    }) as Promise<T>;

    this.queueTail = run.then(
      () => undefined,
      () => undefined,
    );
    return run as Promise<T>;
  }
}

export function getArxivRequestScheduler(): ArxivRequestScheduler {
  const globalState = globalThis as typeof globalThis & {
    [ARXIV_SCHEDULER_KEY]?: ArxivRequestScheduler;
  };

  globalState[ARXIV_SCHEDULER_KEY] ??= new ArxivRequestScheduler();
  return globalState[ARXIV_SCHEDULER_KEY];
}

export class ArxivClientError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ArxivClientError";
  }
}

export async function searchArxiv(
  params: ArxivSearchParams,
  fetchImpl: ArxivFetch = fetch,
  scheduler: ArxivRequestScheduler = getArxivRequestScheduler(),
): Promise<ArxivSearchResult> {
  const url = buildArxivUrl(params);
  const feed = await scheduler.schedule(async () => {
    const response = await fetchImpl(url, {
      headers: { Accept: "application/atom+xml, application/xml" },
    });

    if (!response.ok) {
      throw new ArxivClientError(
        `arXiv request failed with status ${response.status}`,
        response.status,
      );
    }

    return parseArxivFeed(await response.text());
  });

  return {
    papers: feed.entries.map(mapArxivEntry),
    total: feed.total,
    page: params.page,
    pageSize: ARXIV_PAGE_SIZE,
  };
}

export function buildArxivUrl(params: ArxivSearchParams): string {
  validateSearchParams(params);

  const url = new URL(ARXIV_API_URL);
  const query = [`all:${params.keyword.trim()}`];
  if (params.year) {
    query.push(
      `submittedDate:[${params.year.from}01010000 TO ${params.year.to}12312359]`,
    );
  }

  url.searchParams.set("search_query", query.join(" AND "));
  url.searchParams.set("start", String((params.page - 1) * ARXIV_PAGE_SIZE));
  url.searchParams.set("max_results", String(ARXIV_PAGE_SIZE));
  return url.toString();
}

export function parseArxivFeed(xml: string): {
  total: number;
  entries: Record<string, unknown>[];
} {
  let parsed: unknown;
  try {
    if (XMLValidator.validate(xml) !== true) {
      throw new ArxivClientError("arXiv returned invalid XML");
    }
    parsed = xmlParser.parse(xml);
  } catch (error) {
    if (error instanceof ArxivClientError) {
      throw error;
    }
    throw new ArxivClientError("arXiv returned invalid XML");
  }

  const feed = getValue(parsed, "feed");
  if (!isRecord(feed)) {
    throw new ArxivClientError("arXiv response does not contain an Atom feed");
  }

  const entries = asArray(feed.entry).filter(isRecord);
  const total = readNonNegativeInteger(getValue(feed, "totalResults")) ?? 0;
  return { total, entries };
}

export function mapArxivEntry(entry: Record<string, unknown>): PaperRecord {
  const entryId = readString(getValue(entry, "id"));
  const identifier = normalizeArxivIdentifier(entryId);
  const officialUrl = normalizeArxivAbstractUrl(entryId, identifier);
  const pdfUrl = readPdfUrl(getValue(entry, "link"), identifier);
  const access = resolveOpenAccess({
    source: "arXiv",
    officialOpenAccess: true,
    pdfUrl,
    officialUrl,
  });

  return {
    title: cleanText(getValue(entry, "title")) ?? "未命名文献",
    authors: readAuthors(getValue(entry, "author")),
    abstract: cleanText(getValue(entry, "summary")),
    year: readYear(getValue(entry, "published")),
    venue: "arXiv",
    identifier,
    citationCount: null,
    sources: ["arXiv"],
    openAccessStatus: access.status,
    pdfUrl: access.pdfUrl,
    officialUrl: access.officialUrl,
  };
}

function validateSearchParams(params: ArxivSearchParams): void {
  if (params.keyword.trim().length === 0) {
    throw new ArxivClientError("arXiv keyword cannot be empty");
  }
  if (!Number.isInteger(params.page) || params.page < 1) {
    throw new ArxivClientError("arXiv page must be a positive integer");
  }
  if (
    params.year &&
    (!isValidYear(params.year.from) ||
      !isValidYear(params.year.to) ||
      params.year.from > params.year.to)
  ) {
    throw new ArxivClientError("arXiv year range is invalid");
  }
}

function getValue(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

function readString(value: unknown): string | null {
  if (typeof value === "string" && value.trim().length > 0) {
    return value;
  }
  if (isRecord(value)) {
    const text = getValue(value, "#text");
    return typeof text === "string" && text.trim().length > 0 ? text : null;
  }
  return null;
}

function cleanText(value: unknown): string | null {
  const text = readString(value)?.replace(/\s+/g, " ").trim();
  return text && text.length > 0 ? text : null;
}

function readAuthors(value: unknown): string[] {
  return asArray(value).flatMap((author) => {
    const name = cleanText(getValue(author, "name"));
    return name ? [name] : [];
  });
}

function readYear(value: unknown): number | null {
  const date = readString(value);
  if (!date) {
    return null;
  }
  const year = Number.parseInt(date.slice(0, 4), 10);
  return isValidYear(year) ? year : null;
}

function readNonNegativeInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

function readPdfUrl(value: unknown, identifier: string | null): string | null {
  for (const link of asArray(value)) {
    const rel = readString(getValue(link, "@_rel"));
    const type = readString(getValue(link, "@_type"));
    const title = readString(getValue(link, "@_title"));
    const href = readString(getValue(link, "@_href"));
    if (
      href &&
      (type === "application/pdf" ||
        title?.toLowerCase() === "pdf" ||
        rel === "related")
    ) {
      return href;
    }
  }

  return identifier ? `https://arxiv.org/pdf/${identifier}.pdf` : null;
}

function normalizeArxivIdentifier(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const match = value.match(/arxiv\.org\/(?:abs|pdf)\/([^?#]+?)(?:\.pdf)?$/i);
  return match ? `arXiv:${match[1]}` : value;
}

function normalizeArxivAbstractUrl(
  entryId: string | null,
  identifier: string | null,
): string | null {
  if (entryId?.includes("arxiv.org/abs/")) {
    return entryId;
  }
  return identifier
    ? `https://arxiv.org/abs/${identifier.replace(/^arXiv:/i, "")}`
    : entryId;
}

function isValidYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1000 && value <= 9999;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
