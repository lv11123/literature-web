import type { PaperRecord } from "@/types/paper";
import { resolveOpenAccess } from "../../papers/open-access";

const OPENALEX_WORKS_URL = "https://api.openalex.org/works";
const OPENALEX_PAGE_SIZE = 20 as const;

export type OpenAlexYearRange = {
  from: number;
  to: number;
};

export type OpenAlexSearchParams = {
  keyword: string;
  year?: OpenAlexYearRange;
  openAccessOnly?: boolean;
  page: number;
};

export type OpenAlexSearchResult = {
  papers: PaperRecord[];
  total: number;
  page: number;
  pageSize: typeof OPENALEX_PAGE_SIZE;
};

export type OpenAlexFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<OpenAlexFetchResponse>;

export type OpenAlexFetchResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

export class OpenAlexClientError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "OpenAlexClientError";
  }
}

type OpenAlexWork = {
  display_name?: unknown;
  title?: unknown;
  authorships?: unknown;
  abstract_inverted_index?: unknown;
  publication_year?: unknown;
  primary_location?: unknown;
  doi?: unknown;
  ids?: unknown;
  cited_by_count?: unknown;
  open_access?: unknown;
  best_oa_location?: unknown;
};

type OpenAlexResponse = {
  meta?: unknown;
  results?: unknown;
};

export async function searchOpenAlex(
  params: OpenAlexSearchParams,
  fetchImpl: OpenAlexFetch = fetch,
): Promise<OpenAlexSearchResult> {
  const url = buildOpenAlexUrl(params);
  const response = await fetchImpl(url, {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new OpenAlexClientError(
      `OpenAlex request failed with status ${response.status}`,
      response.status,
    );
  }

  const payload = await response.json();
  if (!isOpenAlexResponse(payload)) {
    throw new OpenAlexClientError("OpenAlex returned an invalid response");
  }

  return {
    papers: payload.results.map(mapOpenAlexWork),
    total: readNonNegativeInteger(payload.meta?.count) ?? 0,
    page: params.page,
    pageSize: OPENALEX_PAGE_SIZE,
  };
}

export function buildOpenAlexUrl(params: OpenAlexSearchParams): string {
  validateSearchParams(params);

  const url = new URL(OPENALEX_WORKS_URL);
  url.searchParams.set("search", params.keyword.trim());
  url.searchParams.set("page", String(params.page));
  url.searchParams.set("per-page", String(OPENALEX_PAGE_SIZE));

  const filters: string[] = [];
  if (params.year) {
    filters.push(
      `from_publication_date:${params.year.from}-01-01`,
      `to_publication_date:${params.year.to}-12-31`,
    );
  }
  if (params.openAccessOnly) {
    filters.push("is_oa:true");
  }
  if (filters.length > 0) {
    url.searchParams.set("filter", filters.join(","));
  }

  // The key is server configuration; callers cannot provide one in params.
  const apiKey = process.env.OPENALEX_API_KEY;
  if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  return url.toString();
}

export function mapOpenAlexWork(work: OpenAlexWork): PaperRecord {
  const primaryLocation = isRecord(work.primary_location)
    ? work.primary_location
    : undefined;
  const primarySource = isRecord(primaryLocation?.source)
    ? primaryLocation.source
    : undefined;
  const bestOpenAccessLocation = isRecord(work.best_oa_location)
    ? work.best_oa_location
    : undefined;
  const openAccess = isRecord(work.open_access) ? work.open_access : undefined;
  const isOpenAccess = readBoolean(openAccess?.is_oa);

  const doi = normalizeDoi(
    readString(work.doi) ?? readString(getValue(work.ids, "doi")),
  );
  const officialUrl =
    readString(getValue(primaryLocation, "landing_page_url")) ??
    (doi ? `https://doi.org/${doi}` : null);
  const access = resolveOpenAccess({
    source: "OpenAlex",
    officialOpenAccess: isOpenAccess,
    pdfUrl:
      readString(getValue(bestOpenAccessLocation, "pdf_url")) ??
      readString(getValue(primaryLocation, "pdf_url")),
    officialUrl,
  });

  return {
    title:
      readString(work.display_name) ?? readString(work.title) ?? "未命名文献",
    authors: readAuthors(work.authorships),
    abstract: reconstructAbstract(work.abstract_inverted_index),
    year: readInteger(work.publication_year),
    venue: readString(getValue(primarySource, "display_name")),
    identifier: doi ?? readString(getValue(work.ids, "openalex")),
    citationCount: readNonNegativeInteger(work.cited_by_count),
    sources: ["OpenAlex"],
    openAccessStatus: access.status,
    pdfUrl: access.pdfUrl,
    officialUrl: access.officialUrl,
  };
}

export function reconstructAbstract(value: unknown): string | null {
  if (!isRecord(value)) {
    return null;
  }

  const words: Array<{ position: number; word: string }> = [];
  for (const [word, positions] of Object.entries(value)) {
    if (!Array.isArray(positions)) {
      continue;
    }
    for (const position of positions) {
      if (
        typeof position === "number" &&
        Number.isInteger(position) &&
        position >= 0
      ) {
        words.push({ position, word });
      }
    }
  }

  words.sort((left, right) => left.position - right.position);
  return words.length > 0 ? words.map(({ word }) => word).join(" ") : null;
}

function validateSearchParams(params: OpenAlexSearchParams): void {
  if (params.keyword.trim().length === 0) {
    throw new OpenAlexClientError("OpenAlex keyword cannot be empty");
  }
  if (!Number.isInteger(params.page) || params.page < 1) {
    throw new OpenAlexClientError("OpenAlex page must be a positive integer");
  }
  if (
    params.year &&
    (!isValidYear(params.year.from) ||
      !isValidYear(params.year.to) ||
      params.year.from > params.year.to)
  ) {
    throw new OpenAlexClientError("OpenAlex year range is invalid");
  }
}

function isOpenAlexResponse(value: unknown): value is OpenAlexResponse & {
  results: OpenAlexWork[];
  meta?: Record<string, unknown>;
} {
  if (!isRecord(value) || !Array.isArray(value.results)) {
    return false;
  }
  return value.results.every(isRecord);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getValue(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function readBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function readInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function readNonNegativeInteger(value: unknown): number | null {
  const integer = readInteger(value);
  return integer !== null && integer >= 0 ? integer : null;
}

function readAuthors(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((authorship) => {
    const author = getValue(authorship, "author");
    const name = readString(getValue(author, "display_name"));
    return name ? [name] : [];
  });
}

function normalizeDoi(value: string | null): string | null {
  if (!value) {
    return null;
  }
  return value
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "");
}

function isValidYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1000 && value <= 9999;
}
