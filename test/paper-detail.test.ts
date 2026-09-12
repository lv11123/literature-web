import { describe, expect, it } from "vitest";
import { parsePaperDetailRecord } from "../src/lib/paper-detail";

const paper = {
  title: "Safe paper",
  authors: ["A. Author"],
  abstract: "Abstract",
  year: 2024,
  venue: "Example Journal",
  identifier: "10.1000/safe",
  citationCount: 1,
  sources: ["Crossref"],
  openAccessStatus: "open",
  pdfUrl: "https://repository.example/safe.pdf",
  officialUrl: "https://publisher.example/safe",
};

describe("paper detail query validation", () => {
  it("accepts a valid record and validates nested source records", () => {
    const parsed = parsePaperDetailRecord(
      JSON.stringify({
        ...paper,
        sourceRecords: [{ ...paper, sources: ["Crossref"] }],
      }),
    );

    expect(parsed?.title).toBe("Safe paper");
    expect(parsed?.sourceRecords).toHaveLength(1);
  });

  it.each([
    {
      name: "script URL",
      value: { ...paper, pdfUrl: "javascript:alert(1)" },
    },
    {
      name: "private PDF host",
      value: { ...paper, pdfUrl: "https://127.0.0.1/paper.pdf" },
    },
    {
      name: "malformed source record",
      value: { ...paper, sourceRecords: [{ ...paper, sources: "Crossref" }] },
    },
    {
      name: "unknown source",
      value: { ...paper, sources: ["Untrusted source"] },
    },
    {
      name: "empty author",
      value: { ...paper, authors: [" "] },
    },
    {
      name: "oversized author",
      value: { ...paper, authors: ["a".repeat(501)] },
    },
  ])("rejects $name", ({ value }) => {
    expect(parsePaperDetailRecord(JSON.stringify(value))).toBeNull();
  });

  it("rejects an oversized nested source-record collection", () => {
    const sourceRecords = Array.from({ length: 4 }, () => ({ ...paper }));
    expect(
      parsePaperDetailRecord(JSON.stringify({ ...paper, sourceRecords })),
    ).toBeNull();
  });

  it("rejects an oversized serialized detail record", () => {
    const largeRecord = {
      ...paper,
      abstract: "x".repeat(100_000),
      authors: Array.from({ length: 100 }, () => "a".repeat(500)),
    };
    const sourceRecords = Array.from({ length: 3 }, () => largeRecord);

    expect(
      parsePaperDetailRecord(JSON.stringify({ ...paper, sourceRecords })),
    ).toBeNull();
  });
});
