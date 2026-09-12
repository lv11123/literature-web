import type { SearchResultPaper } from "../types/paper";
import { parseLibraryPaper } from "./library/validation";

const MAX_DETAIL_RECORD_LENGTH = 400_000;

export function buildPaperDetailHref(paper: SearchResultPaper): string {
  const identifier = (paper.identifier ?? paper.title) || "paper";
  const record = encodeURIComponent(JSON.stringify(paper));
  return `/papers/${encodeURIComponent(identifier)}?record=${record}`;
}

export function parsePaperDetailRecord(
  value: string | undefined,
): SearchResultPaper | null {
  if (!value || value.length > MAX_DETAIL_RECORD_LENGTH) {
    return null;
  }

  try {
    return parseLibraryPaper(JSON.parse(value));
  } catch {
    return null;
  }
}
