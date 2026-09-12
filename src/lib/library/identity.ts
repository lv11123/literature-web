import { createHash } from "node:crypto";
import {
  normalizeAuthors,
  normalizeDoi,
  normalizeTitle,
} from "../papers/deduplicate";
import type { PaperRecord } from "../../types/paper";

export function buildStablePaperId(paper: PaperRecord): string {
  const identity = buildPaperIdentity(paper);
  const digest = createHash("sha256")
    .update(`literature-paper-v1:${identity}`)
    .digest();

  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;

  const hex = digest.toString("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function buildPaperIdentity(paper: PaperRecord): string {
  const doi = normalizeDoi(paper.identifier) ?? normalizeDoi(paper.officialUrl);
  if (doi) {
    return `doi:${doi}`;
  }

  const identifier = paper.identifier?.trim().toLocaleLowerCase();
  if (identifier) {
    return `identifier:${identifier}`;
  }

  return [
    "metadata",
    normalizeTitle(paper.title),
    paper.year ?? "unknown-year",
    normalizeAuthors(paper.authors),
  ].join("|");
}
