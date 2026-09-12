import { describe, expect, it } from "vitest";
import type { PaperRecord } from "../src/types/paper";
import {
  DEFAULT_COMPREHENSIVE_SORT_WEIGHTS,
  sortPapers,
} from "../src/lib/papers/sort";

function paper(overrides: Partial<PaperRecord> = {}): PaperRecord {
  return {
    title: "Unrelated paper",
    authors: ["Yuan Li"],
    abstract: "An unrelated abstract.",
    year: 2024,
    venue: "Example Journal",
    identifier: null,
    citationCount: 0,
    sources: ["OpenAlex"],
    openAccessStatus: "unknown",
    pdfUrl: null,
    officialUrl: "https://example.org/paper",
    ...overrides,
  };
}

describe("comprehensive paper sorting", () => {
  it("exposes readable default weights that add up to one", () => {
    expect(DEFAULT_COMPREHENSIVE_SORT_WEIGHTS).toEqual({
      relevance: 0.4,
      recency: 0.25,
      citations: 0.2,
      openPdf: 0.15,
    });
  });

  it("ranks title matches above author and abstract-only matches", () => {
    const result = sortPapers(
      [
        paper({ identifier: "abstract", abstract: "Search systems" }),
        paper({ identifier: "author", authors: ["Search Systems"] }),
        paper({ identifier: "title", title: "Search Systems" }),
      ],
      "search systems",
      {
        weights: { relevance: 1, recency: 0, citations: 0, openPdf: 0 },
        referenceYear: 2024,
      },
    );

    expect(result.map((record) => record.identifier)).toEqual([
      "title",
      "author",
      "abstract",
    ]);
  });

  it("combines relevance, recency, citations and open PDF with default weights", () => {
    const result = sortPapers(
      [
        paper({
          identifier: "relevant",
          title: "Search Systems",
          year: 2021,
        }),
        paper({
          identifier: "broad",
          year: 2024,
          citationCount: 100,
          openAccessStatus: "open",
          pdfUrl: "https://example.org/broad.pdf",
        }),
      ],
      "search systems",
      { referenceYear: 2024 },
    );

    expect(result.map((record) => record.identifier)).toEqual([
      "broad",
      "relevant",
    ]);
  });

  it("allows one factor to be made decisive with adjustable weights", () => {
    const result = sortPapers(
      [
        paper({
          identifier: "relevant",
          title: "Search Systems",
          year: 2020,
          citationCount: 0,
        }),
        paper({
          identifier: "recent-open",
          year: 2024,
          citationCount: 100,
          openAccessStatus: "open",
          pdfUrl: "https://example.org/paper.pdf",
        }),
      ],
      "search systems",
      {
        weights: { relevance: 1, recency: 0, citations: 0, openPdf: 0 },
        referenceYear: 2024,
      },
    );

    expect(result.map((record) => record.identifier)).toEqual([
      "relevant",
      "recent-open",
    ]);
  });

  it("requires both open status and a PDF address for the open PDF factor", () => {
    const result = sortPapers(
      [
        paper({
          identifier: "open-with-pdf",
          openAccessStatus: "open",
          pdfUrl: "https://example.org/paper.pdf",
        }),
        paper({ identifier: "open-without-pdf", openAccessStatus: "open" }),
        paper({
          identifier: "unknown-with-pdf",
          pdfUrl: "https://example.org/paper.pdf",
        }),
      ],
      "",
      { weights: { relevance: 0, recency: 0, citations: 0, openPdf: 1 } },
    );

    expect(result.map((record) => record.identifier)).toEqual([
      "open-with-pdf",
      "open-without-pdf",
      "unknown-with-pdf",
    ]);
  });

  it("handles missing metadata, keeps ties stable and does not mutate input", () => {
    const input = [
      paper({
        identifier: "first",
        title: "",
        authors: [],
        abstract: null,
        year: null,
        citationCount: null,
      }),
      paper({
        identifier: "second",
        title: "",
        authors: [],
        abstract: null,
        year: null,
        citationCount: null,
      }),
    ];

    const result = sortPapers(input, "", {
      referenceYear: 2024,
      weights: { relevance: 0, recency: 1, citations: 0, openPdf: 0 },
    });

    expect(result.map((record) => record.identifier)).toEqual([
      "first",
      "second",
    ]);
    expect(input.map((record) => record.identifier)).toEqual([
      "first",
      "second",
    ]);
  });

  it("rejects invalid weight and recency configurations", () => {
    expect(() =>
      sortPapers([], "paper", {
        weights: { relevance: -1 },
        referenceYear: 2024,
      }),
    ).toThrow("finite and non-negative");
    expect(() =>
      sortPapers([], "paper", {
        weights: { relevance: 0, recency: 0, citations: 0, openPdf: 0 },
        referenceYear: 2024,
      }),
    ).toThrow("positive total");
    expect(() =>
      sortPapers([], "paper", { referenceYear: 2024, recencyWindowYears: 0 }),
    ).toThrow("recency window must be positive");
  });
});
