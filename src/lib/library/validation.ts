import type {
  OpenAccessStatus,
  PaperRecord,
  SearchResultPaper,
} from "../../types/paper";
import { getSafeExternalUrl } from "../papers/safe-url";

const OPEN_ACCESS_STATUSES: OpenAccessStatus[] = ["open", "closed", "unknown"];
const ALLOWED_SOURCES = new Set(["OpenAlex", "Crossref", "arXiv"]);
const MAX_SOURCE_RECORDS = 3;
const MAX_TITLE_LENGTH = 1_000;
const MAX_ABSTRACT_LENGTH = 100_000;
const MAX_VENUE_LENGTH = 1_000;
const MAX_IDENTIFIER_LENGTH = 500;
const MAX_URL_LENGTH = 2_048;

export function parseLibraryPaper(value: unknown): SearchResultPaper | null {
  if (!isRecord(value)) {
    return null;
  }

  const paper = parsePaperRecord(value);
  if (!paper) {
    return null;
  }

  if (!("sourceRecords" in value)) {
    return paper;
  }

  if (!Array.isArray(value.sourceRecords)) {
    return null;
  }
  if (value.sourceRecords.length > MAX_SOURCE_RECORDS) {
    return null;
  }

  const sourceRecords = value.sourceRecords.map(parsePaperRecord);
  if (sourceRecords.some((record) => record === null)) {
    return null;
  }

  return {
    ...paper,
    sourceRecords: sourceRecords as PaperRecord[],
  };
}

export function sanitizePaperRecord(record: PaperRecord): PaperRecord {
  return {
    title: record.title.trim().slice(0, MAX_TITLE_LENGTH),
    authors: uniqueStrings(record.authors),
    abstract: normalizeNullableText(record.abstract),
    year: record.year,
    venue: normalizeNullableText(record.venue),
    identifier: normalizeNullableText(record.identifier),
    citationCount: record.citationCount,
    sources: uniqueStrings(record.sources),
    openAccessStatus: record.openAccessStatus,
    pdfUrl: normalizeHttpUrl(record.pdfUrl),
    officialUrl: normalizeHttpUrl(record.officialUrl),
  };
}

function parsePaperRecord(value: unknown): PaperRecord | null {
  if (!isRecord(value)) {
    return null;
  }

  const authors = readStringArray(value.authors);
  const sources = readStringArray(value.sources);
  if (
    typeof value.title !== "string" ||
    value.title.trim().length === 0 ||
    value.title.length > MAX_TITLE_LENGTH ||
    authors === null ||
    authors.length > 100 ||
    sources === null ||
    sources.length === 0 ||
    sources.length > ALLOWED_SOURCES.size ||
    !sources.every((source) => source.trim().length > 0) ||
    !sources.every((source) => ALLOWED_SOURCES.has(source)) ||
    !OPEN_ACCESS_STATUSES.includes(value.openAccessStatus as OpenAccessStatus)
  ) {
    return null;
  }

  if (
    !isNullableString(value.abstract) ||
    !isNullableString(value.venue) ||
    (value.abstract !== null && value.abstract.length > MAX_ABSTRACT_LENGTH) ||
    (value.venue !== null && value.venue.length > MAX_VENUE_LENGTH)
  ) {
    return null;
  }
  if (
    !isNullableString(value.identifier) ||
    !isNullableString(value.pdfUrl) ||
    (value.identifier !== null &&
      value.identifier.length > MAX_IDENTIFIER_LENGTH) ||
    (value.pdfUrl !== null && value.pdfUrl.length > MAX_URL_LENGTH)
  ) {
    return null;
  }
  if (
    !isNullableString(value.officialUrl) ||
    (value.officialUrl !== null && value.officialUrl.length > MAX_URL_LENGTH)
  ) {
    return null;
  }
  if (
    !isNullableInteger(value.year) ||
    !isNullableInteger(value.citationCount)
  ) {
    return null;
  }
  if (value.year !== null && (value.year < 1000 || value.year > 9999)) {
    return null;
  }
  if (value.citationCount !== null && value.citationCount < 0) {
    return null;
  }
  if (value.pdfUrl !== null && normalizeHttpUrl(value.pdfUrl) === null) {
    return null;
  }
  if (
    value.officialUrl !== null &&
    normalizeHttpUrl(value.officialUrl) === null
  ) {
    return null;
  }

  return {
    title: value.title,
    authors,
    abstract: value.abstract,
    year: value.year,
    venue: value.venue,
    identifier: value.identifier,
    citationCount: value.citationCount,
    sources,
    openAccessStatus: value.openAccessStatus as OpenAccessStatus,
    pdfUrl: value.pdfUrl,
    officialUrl: value.officialUrl,
  };
}

function readStringArray(value: unknown): string[] | null {
  if (
    !Array.isArray(value) ||
    !value.every(
      (item) =>
        typeof item === "string" &&
        item.trim().length > 0 &&
        item.length <= 500,
    )
  ) {
    return null;
  }
  return value;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isNullableInteger(value: unknown): value is number | null {
  return (
    value === null || (typeof value === "number" && Number.isInteger(value))
  );
}

function normalizeNullableText(value: string | null): string | null {
  const normalized = value?.trim() ?? "";
  return normalized.length > 0 ? normalized : null;
}

function normalizeHttpUrl(value: string | null): string | null {
  if (value === null || value.trim().length === 0) {
    return null;
  }

  try {
    const url = new URL(value);
    return getSafeExternalUrl(url.toString());
  } catch {
    return null;
  }
}

function uniqueStrings(values: readonly string[]): string[] {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
