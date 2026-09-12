import { describe, expect, it } from "vitest";
import type { PaperRecord } from "../src/types/paper";
import {
  deduplicatePapers,
  normalizeAuthors,
  normalizeDoi,
  normalizeTitle,
} from "../src/lib/papers/deduplicate";

function paper(overrides: Partial<PaperRecord> = {}): PaperRecord {
  return {
    title: "A Study of Search Systems",
    authors: ["Yuan Li", "Yue Huang"],
    abstract: "A complete abstract.",
    year: 2024,
    venue: "Example Journal",
    identifier: null,
    citationCount: 10,
    sources: ["OpenAlex"],
    openAccessStatus: "unknown",
    pdfUrl: null,
    officialUrl: "https://example.org/paper",
    ...overrides,
  };
}

describe("paper deduplication", () => {
  it("normalizes DOI, title and author forms", () => {
    expect(normalizeDoi("https://doi.org/10.1145/ABC.123.")).toBe(
      "10.1145/abc.123",
    );
    expect(normalizeTitle("A Study: Of Search Systems!")).toBe(
      "a study of search systems",
    );
    expect(normalizeAuthors(["Li, Yuan", "Yue Huang"])).toBe(
      "huang yue|li yuan",
    );
  });

  it("merges records with the same normalized DOI first", () => {
    const result = deduplicatePapers([
      paper({
        identifier: "https://doi.org/10.1145/ABC.123",
        sources: ["OpenAlex"],
      }),
      paper({
        title: "A Different Display Title",
        authors: ["Another Author"],
        identifier: "doi:10.1145/abc.123",
        sources: ["Crossref"],
        citationCount: 25,
        openAccessStatus: "open",
        pdfUrl: "https://example.org/open.pdf",
      }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      identifier: "10.1145/abc.123",
      citationCount: 25,
      sources: ["OpenAlex", "Crossref"],
      openAccessStatus: "open",
      pdfUrl: "https://example.org/open.pdf",
      officialUrl: "https://doi.org/10.1145/abc.123",
    });
    expect(result[0]?.sourceRecords).toEqual([
      expect.objectContaining({
        identifier: "https://doi.org/10.1145/ABC.123",
      }),
      expect.objectContaining({ identifier: "doi:10.1145/abc.123" }),
    ]);
  });

  it("uses source priority for conflicts and preserves every original record", () => {
    const openAlexRecord = paper({
      title: "OpenAlex title",
      authors: ["OpenAlex Author"],
      abstract: "OpenAlex abstract",
      year: 2023,
      venue: "OpenAlex venue",
      identifier: "10.1000/conflict",
      citationCount: 40,
      sources: ["OpenAlex"],
    });
    const crossrefRecord = paper({
      title: "Crossref title",
      authors: ["Crossref Author"],
      abstract: "Crossref abstract",
      year: 2024,
      venue: "Crossref venue",
      identifier: "https://doi.org/10.1000/conflict",
      citationCount: 12,
      sources: ["Crossref"],
    });

    const result = deduplicatePapers([openAlexRecord, crossrefRecord]);

    expect(result[0]).toMatchObject({
      title: "Crossref title",
      authors: ["Crossref Author"],
      abstract: "Crossref abstract",
      year: 2024,
      venue: "Crossref venue",
      citationCount: 40,
    });
    expect(result[0]?.sourceRecords).toEqual([openAlexRecord, crossrefRecord]);
    expect(result[0]?.sourceRecords[0]).not.toBe(result[0]);
  });

  it("merges no-DOI records only when title, year and all authors match", () => {
    const result = deduplicatePapers([
      paper({
        title: "A Study: Of Search Systems",
        identifier: "arXiv:2401.12345",
        sources: ["arXiv"],
      }),
      paper({
        title: "a study of search systems",
        identifier: "another-source-id",
        authors: ["Li, Yuan", "Huang Yue"],
        sources: ["OpenAlex"],
      }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]?.sources).toEqual(["arXiv", "OpenAlex"]);
  });

  it("does not merge similar titles or records with different years/authors", () => {
    const result = deduplicatePapers([
      paper({ title: "A Study of Search Systems" }),
      paper({ title: "A Study of Search System" }),
      paper({ year: 2023 }),
      paper({ authors: ["Different Author"] }),
    ]);

    expect(result).toHaveLength(4);
  });

  it("does not use incomplete metadata or mix DOI and no-DOI records", () => {
    const result = deduplicatePapers([
      paper({ identifier: "10.1145/abc.123" }),
      paper({ identifier: null }),
      paper({ authors: [], identifier: null }),
      paper({ authors: [], identifier: null }),
    ]);

    expect(result).toHaveLength(4);
  });

  it("keeps unrelated records and preserves input order", () => {
    const result = deduplicatePapers([
      paper({ title: "First Paper", identifier: "10.1000/first" }),
      paper({ title: "Second Paper", identifier: "10.1000/second" }),
    ]);

    expect(result.map((record) => record.title)).toEqual([
      "First Paper",
      "Second Paper",
    ]);
  });

  it("preserves a citation count of zero when merging records", () => {
    const result = deduplicatePapers([
      paper({ identifier: "10.1000/zero", citationCount: 0 }),
      paper({
        identifier: "https://doi.org/10.1000/zero",
        citationCount: null,
        sources: ["Crossref"],
      }),
    ]);

    expect(result[0]?.citationCount).toBe(0);
  });
});
