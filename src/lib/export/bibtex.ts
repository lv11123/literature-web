import type { PaperRecord } from "../../types/paper";

const BIBTEX_ESCAPES: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  "#": "\\#",
  $: "\\$",
  "%": "\\%",
  "&": "\\&",
  _: "\\_",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
};

export function createBibtex(paper: PaperRecord): string {
  const doi = extractDoi(paper.identifier);
  const fields = [
    field("title", paper.title),
    field("author", formatAuthors(paper.authors)),
    field("abstract", paper.abstract),
    field("year", paper.year === null ? null : String(paper.year)),
    field("venue", paper.venue),
    field("doi", doi),
    field("identifier", doi ? null : paper.identifier),
    field("url", getExportUrl(paper)),
  ].filter((value): value is BibtexField => value !== null);

  const body = fields
    .map(({ name, value }) => `  ${name} = {${escapeBibtex(value)}},`)
    .join("\n");

  return `@misc{${createCitationKey(paper)},\n${body}\n}`;
}

export function createBibtexCollection(papers: readonly PaperRecord[]): string {
  return papers.map(createBibtex).join("\n\n");
}

export function getBibtexCollectionFilename(): string {
  return "selected-literature.bib";
}

export function getBibtexFilename(paper: PaperRecord): string {
  return `${createCitationKey(paper)}.bib`;
}

export function buildBibtexDownloadHref(paper: PaperRecord): string {
  return `data:text/plain;charset=utf-8,${encodeURIComponent(createBibtex(paper))}`;
}

type BibtexField = {
  name: string;
  value: string;
};

function field(name: string, value: string | null): BibtexField | null {
  const normalized = value?.trim();
  return normalized ? { name, value: normalized } : null;
}

function formatAuthors(authors: readonly string[]): string | null {
  const names = authors.map((author) => author.trim()).filter(Boolean);
  return names.length > 0 ? names.join(" and ") : null;
}

function extractDoi(identifier: string | null): string | null {
  if (!identifier) {
    return null;
  }

  const match = identifier.match(/(?:https?:\/\/)?(?:dx\.)?doi\.org\/(.+)$/i);
  if (match) {
    return match[1].replace(/[.,;]+$/, "").trim() || null;
  }

  const prefixed = identifier.match(/^doi:\s*(.+)$/i);
  if (prefixed) {
    return prefixed[1].replace(/[.,;]+$/, "").trim() || null;
  }

  const direct = identifier.match(/^10\.\d{4,9}\/\S+$/i);
  return direct ? direct[0].replace(/[.,;]+$/, "").trim() || null : null;
}

function getExportUrl(paper: PaperRecord): string | null {
  if (paper.officialUrl?.trim()) {
    return paper.officialUrl.trim();
  }

  return paper.openAccessStatus === "open" && paper.pdfUrl?.trim()
    ? paper.pdfUrl.trim()
    : null;
}

function escapeBibtex(value: string): string {
  return value.replace(/[\\{}#$%&_~^]/g, (character) => {
    return BIBTEX_ESCAPES[character] ?? character;
  });
}

function createCitationKey(paper: PaperRecord): string {
  const author = paper.authors[0] ?? "paper";
  const authorPart = author
    .split(",")[0]
    .split(/\s+/)
    .at(-1)
    ?.replace(/[^a-zA-Z0-9]/g, "");
  const yearPart = paper.year === null ? "nd" : String(paper.year);
  const hash = stableHash(
    `${paper.title}|${paper.identifier ?? ""}|${paper.year ?? ""}`,
  );

  return `${authorPart || "paper"}${yearPart}${hash}`.toLowerCase();
}

function stableHash(value: string): string {
  let hash = 0;
  for (const character of value) {
    hash = (hash * 31 + character.codePointAt(0)!) >>> 0;
  }
  return hash.toString(36);
}
