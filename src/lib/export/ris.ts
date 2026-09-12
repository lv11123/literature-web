import type { PaperRecord } from "../../types/paper";

type RisType = "JOUR" | "CONF" | "GEN";

export function createRis(paper: PaperRecord): string {
  const type = inferRisType(paper.venue);
  const lines = [`TY  - ${type}`];

  addLine(lines, "TI", paper.title);
  for (const author of paper.authors) {
    addLine(lines, "AU", author);
  }
  addLine(lines, "AB", paper.abstract);
  addLine(lines, "PY", paper.year === null ? null : String(paper.year));

  if (type === "JOUR") {
    addLine(lines, "JO", paper.venue);
  } else {
    addLine(lines, "T2", paper.venue);
  }

  const doi = extractDoi(paper.identifier);
  addLine(lines, "DO", doi);
  addLine(lines, "ID", doi ? null : paper.identifier);
  addLine(lines, "UR", getExportUrl(paper));
  lines.push("ER  -");

  return `${lines.join("\n")}\n`;
}

export function createRisCollection(papers: readonly PaperRecord[]): string {
  return papers.map(createRis).join("\n");
}

export function getRisCollectionFilename(): string {
  return "selected-literature.ris";
}

export function getRisFilename(paper: PaperRecord): string {
  return `${createRisKey(paper)}.ris`;
}

export function buildRisDownloadHref(paper: PaperRecord): string {
  return `data:text/plain;charset=utf-8,${encodeURIComponent(createRis(paper))}`;
}

function addLine(lines: string[], tag: string, value: string | null): void {
  const normalized = value?.replace(/[\r\n]+/g, " ").trim();
  if (normalized) {
    lines.push(`${tag.padEnd(2, " ")}  - ${normalized}`);
  }
}

function inferRisType(venue: string | null): RisType {
  if (!venue) {
    return "GEN";
  }

  const normalized = venue.toLowerCase();
  if (
    /\b(proceedings|conference|symposium|workshop|congress|colloquium|meeting|conf\.)\b/.test(
      normalized,
    )
  ) {
    return "CONF";
  }
  if (
    /\b(journal|transactions|review|letters|annals|quarterly|magazine)\b/.test(
      normalized,
    )
  ) {
    return "JOUR";
  }
  return "GEN";
}

function extractDoi(identifier: string | null): string | null {
  if (!identifier) {
    return null;
  }

  const match = identifier.match(/(?:https?:\/\/)?(?:dx\.)?doi\.org\/(.+)$/i);
  if (match) {
    return cleanIdentifier(match[1]);
  }

  const prefixed = identifier.match(/^doi:\s*(.+)$/i);
  if (prefixed) {
    return cleanIdentifier(prefixed[1]);
  }

  const direct = identifier.match(/^10\.\d{4,9}\/\S+$/i);
  return direct ? cleanIdentifier(direct[0]) : null;
}

function cleanIdentifier(value: string): string | null {
  return value.replace(/[.,;]+$/, "").trim() || null;
}

function getExportUrl(paper: PaperRecord): string | null {
  if (paper.officialUrl?.trim()) {
    return paper.officialUrl.trim();
  }

  return paper.openAccessStatus === "open" && paper.pdfUrl?.trim()
    ? paper.pdfUrl.trim()
    : null;
}

function createRisKey(paper: PaperRecord): string {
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
