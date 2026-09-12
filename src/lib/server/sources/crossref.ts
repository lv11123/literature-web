import type { PaperRecord } from "@/types/paper";
import { resolveOpenAccess } from "../../papers/open-access";

const CROSSREF_WORKS_URL = "https://api.crossref.org/works";
const CROSSREF_PAGE_SIZE = 20 as const;

export type CrossrefYearRange = {
  from: number;
  to: number;
};

export type CrossrefSearchParams = {
  keyword: string;
  year?: CrossrefYearRange;
  page: number;
};

export type CrossrefSearchResult = {
  papers: PaperRecord[];
  total: number;
  page: number;
  pageSize: typeof CROSSREF_PAGE_SIZE;
};

export type CrossrefFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<CrossrefFetchResponse>;

export type CrossrefFetchResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

export class CrossrefClientError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "CrossrefClientError";
  }
}

type CrossrefItem = {
  title?: unknown;
  author?: unknown;
  abstract?: unknown;
  published?: unknown;
  "published-print"?: unknown;
  "published-online"?: unknown;
  issued?: unknown;
  "container-title"?: unknown;
  event?: unknown;
  DOI?: unknown;
  URL?: unknown;
  "is-referenced-by-count"?: unknown;
  link?: unknown;
  license?: unknown;
};

type CrossrefResponse = {
  status?: unknown;
  message?: unknown;
};

export async function searchCrossref(
  params: CrossrefSearchParams,
  fetchImpl: CrossrefFetch = fetch,
): Promise<CrossrefSearchResult> {
  const url = buildCrossrefUrl(params);
  const mailto = getCrossrefMailto();
  const response = await fetchImpl(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": `LiteratureWeb/0.1 (mailto:${mailto})`,
    },
  });

  if (!response.ok) {
    throw new CrossrefClientError(
      `Crossref request failed with status ${response.status}`,
      response.status,
    );
  }

  const payload = await response.json();
  if (!isCrossrefResponse(payload)) {
    throw new CrossrefClientError("Crossref returned an invalid response");
  }

  const message = payload.message;
  const items = Array.isArray(message.items)
    ? message.items.filter(isRecord)
    : [];

  return {
    papers: items.map(mapCrossrefItem),
    total: readNonNegativeInteger(message["total-results"]) ?? 0,
    page: params.page,
    pageSize: CROSSREF_PAGE_SIZE,
  };
}

export function buildCrossrefUrl(params: CrossrefSearchParams): string {
  validateSearchParams(params);

  const url = new URL(CROSSREF_WORKS_URL);
  url.searchParams.set("query.bibliographic", params.keyword.trim());
  url.searchParams.set(
    "offset",
    String((params.page - 1) * CROSSREF_PAGE_SIZE),
  );
  url.searchParams.set("rows", String(CROSSREF_PAGE_SIZE));
  url.searchParams.set("mailto", getCrossrefMailto());

  if (params.year) {
    url.searchParams.set(
      "filter",
      `from-pub-date:${params.year.from}-01-01,until-pub-date:${params.year.to}-12-31`,
    );
  }

  return url.toString();
}

export function mapCrossrefItem(item: CrossrefItem): PaperRecord {
  const doi = normalizeDoi(readString(item.DOI));
  const officialUrl =
    readString(item.URL) ?? (doi ? `https://doi.org/${doi}` : null);
  const access = resolveOpenAccess({
    source: "Crossref",
    licenseUrl: readLicenseUrl(item.license),
    pdfUrl: readPdfLink(item.link),
    officialUrl,
  });

  return {
    title: readFirstString(item.title) ?? "未命名文献",
    authors: readAuthors(item.author),
    abstract: cleanAbstract(readString(item.abstract)),
    year: readPublicationYear(item),
    venue:
      readFirstString(item["container-title"]) ??
      readString(getValue(item.event, "name")),
    identifier: doi,
    citationCount: readNonNegativeInteger(item["is-referenced-by-count"]),
    sources: ["Crossref"],
    openAccessStatus: access.status,
    pdfUrl: access.pdfUrl,
    officialUrl: access.officialUrl,
  };
}

function getCrossrefMailto(): string {
  const mailto = process.env.CROSSREF_MAILTO?.trim();
  if (!mailto) {
    throw new CrossrefClientError("CROSSREF_MAILTO is not configured");
  }
  return mailto;
}

function validateSearchParams(params: CrossrefSearchParams): void {
  if (params.keyword.trim().length === 0) {
    throw new CrossrefClientError("Crossref keyword cannot be empty");
  }
  if (!Number.isInteger(params.page) || params.page < 1) {
    throw new CrossrefClientError("Crossref page must be a positive integer");
  }
  if (
    params.year &&
    (!isValidYear(params.year.from) ||
      !isValidYear(params.year.to) ||
      params.year.from > params.year.to)
  ) {
    throw new CrossrefClientError("Crossref year range is invalid");
  }
}

function isCrossrefResponse(value: unknown): value is CrossrefResponse & {
  message: Record<string, unknown>;
} {
  return (
    isRecord(value) &&
    isRecord(value.message) &&
    Array.isArray(value.message.items)
  );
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

function readFirstString(value: unknown): string | null {
  if (!Array.isArray(value)) {
    return null;
  }
  return readString(value[0]);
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

  return value.flatMap((author) => {
    const name = readString(getValue(author, "name"));
    if (name) {
      return [name];
    }

    const parts = [
      readString(getValue(author, "given")),
      readString(getValue(author, "family")),
    ].filter((part): part is string => part !== null);
    return parts.length > 0 ? [parts.join(" ")] : [];
  });
}

function readPublicationYear(item: CrossrefItem): number | null {
  for (const field of [
    "published",
    "published-print",
    "published-online",
    "issued",
  ]) {
    const dateParts = getValue(getValue(item, field), "date-parts");
    const firstDate = Array.isArray(dateParts) ? dateParts[0] : undefined;
    const year = Array.isArray(firstDate) ? readInteger(firstDate[0]) : null;
    if (year !== null) {
      return year;
    }
  }
  return null;
}

function readPdfLink(value: unknown): string | null {
  if (!Array.isArray(value)) {
    return null;
  }

  for (const link of value) {
    if (getValue(link, "content-type") === "application/pdf") {
      const url = readString(getValue(link, "URL"));
      if (url) {
        return url;
      }
    }
  }
  return null;
}

function readLicenseUrl(value: unknown): string | null {
  if (!Array.isArray(value)) {
    return null;
  }

  for (const license of value) {
    const url = readString(getValue(license, "URL"));
    if (url) {
      return url;
    }
  }
  return null;
}

function cleanAbstract(value: string | null): string | null {
  if (!value) {
    return null;
  }
  const text = value
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 0 ? text : null;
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
