import type { DeduplicatedPaper, PaperRecord } from "@/types/paper";

const SOURCE_PRIORITY = ["Crossref", "OpenAlex", "arXiv"] as const;

export function deduplicatePapers(
  papers: readonly PaperRecord[],
): DeduplicatedPaper[] {
  const groups = new Map<string, PaperRecord[]>();

  papers.forEach((paper, index) => {
    const key = buildMatchKey(paper) ?? `unmatched:${index}`;

    const group = groups.get(key);
    if (group) {
      group.push(paper);
    } else {
      groups.set(key, [paper]);
    }
  });

  return Array.from(groups.values(), mergePaperRecords);
}

export function normalizeDoi(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const normalized = value
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .replace(/[\s.,;:)[\]}]+$/g, "")
    .toLowerCase();

  return /^10\.\d{4,9}\/\S+$/.test(normalized) ? normalized : null;
}

export function normalizeTitle(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeAuthors(authors: readonly string[]): string {
  return authors
    .map((author) =>
      author
        .normalize("NFKC")
        .toLocaleLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        .replace(/\s+/g, " "),
    )
    .filter(Boolean)
    .map((author) => author.split(" ").sort().join(" "))
    .sort()
    .join("|");
}

function buildMatchKey(paper: PaperRecord): string | null {
  const doi = findDoi(paper);
  if (doi) {
    return `doi:${doi}`;
  }

  const title = normalizeTitle(paper.title);
  const authors = normalizeAuthors(paper.authors);
  if (!title || paper.year === null || !authors) {
    return null;
  }

  return `metadata:${title}|${paper.year}|${authors}`;
}

function findDoi(paper: PaperRecord): string | null {
  return normalizeDoi(paper.identifier) ?? normalizeDoi(paper.officialUrl);
}

function mergePaperRecords(records: readonly PaperRecord[]): DeduplicatedPaper {
  const rankedRecords = records
    .map((record, index) => ({ record, index }))
    .sort(
      (left, right) =>
        getSourcePriority(left.record) - getSourcePriority(right.record) ||
        left.index - right.index,
    )
    .map(({ record }) => record);
  const doi = records.map(findDoi).find(Boolean) ?? null;
  const preferredTitle = rankedRecords.find((record) => hasText(record.title));
  const preferredAuthors = rankedRecords.find(
    (record) => record.authors.length > 0,
  );
  const preferredAbstract = rankedRecords.find((record) =>
    hasText(record.abstract),
  );
  const preferredYear = rankedRecords.find((record) => record.year !== null);
  const preferredVenue = rankedRecords.find((record) => hasText(record.venue));
  const preferredIdentifier = rankedRecords.find((record) =>
    hasText(record.identifier),
  );
  const openPdf = rankedRecords.find(
    (record) => record.openAccessStatus === "open" && hasText(record.pdfUrl),
  );
  const anyPdf = rankedRecords.find((record) => hasText(record.pdfUrl));
  const preferredOfficialUrl = rankedRecords.find((record) =>
    hasText(record.officialUrl),
  );
  const citationCounts = records
    .map((record) => record.citationCount)
    .filter((count): count is number => count !== null);

  return {
    title: preferredTitle?.title ?? "",
    authors: [...(preferredAuthors?.authors ?? [])],
    abstract: preferredAbstract?.abstract ?? null,
    year: preferredYear?.year ?? null,
    venue: preferredVenue?.venue ?? null,
    identifier: doi ?? preferredIdentifier?.identifier ?? null,
    citationCount:
      citationCounts.length > 0 ? Math.max(...citationCounts) : null,
    sources: Array.from(new Set(records.flatMap((record) => record.sources))),
    openAccessStatus: mergeOpenAccessStatus(records),
    pdfUrl: openPdf?.pdfUrl ?? anyPdf?.pdfUrl ?? null,
    officialUrl: doi
      ? `https://doi.org/${doi}`
      : (preferredOfficialUrl?.officialUrl ?? null),
    sourceRecords: records.map(clonePaperRecord),
  };
}

function getSourcePriority(record: PaperRecord): number {
  const knownPriorities = record.sources
    .map((source) =>
      SOURCE_PRIORITY.indexOf(source as (typeof SOURCE_PRIORITY)[number]),
    )
    .filter((priority) => priority >= 0);

  return knownPriorities.length > 0
    ? Math.min(...knownPriorities)
    : SOURCE_PRIORITY.length;
}

function hasText(value: string | null): value is string {
  return value !== null && value.trim().length > 0;
}

function clonePaperRecord(record: PaperRecord): PaperRecord {
  return {
    ...record,
    authors: [...record.authors],
    sources: [...record.sources],
  };
}

function mergeOpenAccessStatus(
  records: readonly PaperRecord[],
): PaperRecord["openAccessStatus"] {
  if (records.some((record) => record.openAccessStatus === "open")) {
    return "open";
  }
  if (records.every((record) => record.openAccessStatus === "closed")) {
    return "closed";
  }
  return "unknown";
}
