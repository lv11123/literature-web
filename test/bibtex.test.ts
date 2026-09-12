import { describe, expect, it } from "vitest";
import type { PaperRecord } from "../src/types/paper";
import { createBibtex, createBibtexCollection } from "../src/lib/export/bibtex";

function paper(overrides: Partial<PaperRecord> = {}): PaperRecord {
  return {
    title: "A practical paper",
    authors: ["Ada Lovelace", "Alan Turing"],
    abstract: "A short abstract.",
    year: 2024,
    venue: "Example Journal",
    identifier: "10.1000/example",
    citationCount: 12,
    sources: ["Crossref"],
    openAccessStatus: "open",
    pdfUrl: "https://example.test/paper.pdf",
    officialUrl: "https://doi.org/10.1000/example",
    ...overrides,
  };
}

describe("createBibtex", () => {
  it("exports a DOI when the identifier contains one", () => {
    const bibtex = createBibtex(paper());

    expect(bibtex).toContain("@misc{");
    expect(bibtex).toContain("title = {A practical paper}");
    expect(bibtex).toContain("author = {Ada Lovelace and Alan Turing}");
    expect(bibtex).toContain("doi = {10.1000/example}");
    expect(bibtex).not.toContain("identifier =");
    expect(bibtex).toContain("venue = {Example Journal}");
  });

  it("keeps a non-DOI identifier without inventing a DOI", () => {
    const bibtex = createBibtex(
      paper({
        identifier: "arXiv:2401.00001",
        officialUrl: null,
        openAccessStatus: "unknown",
      }),
    );

    expect(bibtex).not.toContain("doi =");
    expect(bibtex).toContain("identifier = {arXiv:2401.00001}");
    expect(bibtex).not.toContain("url =");
  });

  it("preserves Chinese text and escapes BibTeX special characters", () => {
    const bibtex = createBibtex(
      paper({
        title: "中文 C++ & AI/ML? #模型_{}\\",
        authors: ["张三 & Co."],
        abstract: null,
        year: null,
        venue: null,
        identifier: null,
        officialUrl: null,
        pdfUrl: null,
      }),
    );

    expect(bibtex).toContain(
      "title = {中文 C++ \\& AI/ML? \\#模型\\_\\{\\}\\textbackslash{}}",
    );
    expect(bibtex).toContain("author = {张三 \\& Co.}");
    expect(bibtex).not.toContain("abstract =");
    expect(bibtex).not.toContain("year =");
    expect(bibtex).not.toContain("venue =");
    expect(bibtex).not.toContain("doi =");
  });

  it("exports selected records together without inventing missing fields", () => {
    const bibtex = createBibtexCollection([
      paper({ title: "Selected paper" }),
      paper({
        title: "中文 & 特殊_标题",
        authors: [],
        abstract: null,
        year: null,
        venue: null,
        identifier: null,
        citationCount: null,
        officialUrl: null,
        pdfUrl: null,
      }),
    ]);
    const entries = bibtex.split("\n\n");

    expect(entries).toHaveLength(2);
    expect(entries[0]).toContain("title = {Selected paper}");
    expect(entries[1]).toContain("title = {中文 \\& 特殊\\_标题}");
    expect(entries[1]).not.toContain("author =");
    expect(entries[1]).not.toContain("abstract =");
    expect(entries[1]).not.toContain("year =");
    expect(entries[1]).not.toContain("venue =");
    expect(entries[1]).not.toContain("identifier =");
  });
});
