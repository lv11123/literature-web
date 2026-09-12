import { describe, expect, it } from "vitest";
import type { PaperRecord } from "../src/types/paper";
import {
  createRis,
  createRisCollection,
  getRisCollectionFilename,
} from "../src/lib/export/ris";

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

describe("createRis", () => {
  it("exports a journal record using the existing metadata", () => {
    const ris = createRis(paper({ venue: "Example Journal" }));

    expect(ris).toContain("TY  - JOUR");
    expect(ris).toContain("TI  - A practical paper");
    expect(ris.match(/AU  - /g)).toHaveLength(2);
    expect(ris).toContain("AB  - A short abstract.");
    expect(ris).toContain("PY  - 2024");
    expect(ris).toContain("JO  - Example Journal");
    expect(ris).toContain("DO  - 10.1000/example");
    expect(ris).toContain("UR  - https://doi.org/10.1000/example");
    expect(ris).toMatch(/ER  -\n$/);
  });

  it("exports a conference record with a conference title field", () => {
    const ris = createRis(
      paper({
        venue: "Proceedings of the Example Conference",
        identifier: "arXiv:2401.00001",
        officialUrl: "https://example.test/conference-paper",
      }),
    );

    expect(ris).toContain("TY  - CONF");
    expect(ris).toContain("T2  - Proceedings of the Example Conference");
    expect(ris).not.toContain("JO  -");
    expect(ris).not.toContain("DO  -");
    expect(ris).toContain("ID  - arXiv:2401.00001");
  });

  it("omits missing metadata instead of emitting empty RIS fields", () => {
    const ris = createRis(
      paper({
        title: "Record with missing fields",
        authors: [],
        abstract: null,
        year: null,
        venue: null,
        identifier: null,
        pdfUrl: null,
        officialUrl: null,
      }),
    );

    expect(ris).toContain("TY  - GEN");
    expect(ris).toContain("TI  - Record with missing fields");
    expect(ris).not.toContain("AU  -");
    expect(ris).not.toContain("AB  -");
    expect(ris).not.toContain("PY  -");
    expect(ris).not.toContain("T2  -");
    expect(ris).not.toContain("DO  -");
    expect(ris).not.toContain("ID  -");
    expect(ris).not.toContain("UR  -");
  });
});

describe("createRisCollection", () => {
  it("combines selected journal and conference records using single-record output", () => {
    const journal = paper({ venue: "Example Journal" });
    const conference = paper({
      title: "Conference paper",
      venue: "Proceedings of the Example Conference",
      identifier: "arXiv:2401.00001",
      officialUrl: "https://example.test/conference-paper",
    });

    const collection = createRisCollection([journal, conference]);

    expect(collection).toBe(`${createRis(journal)}\n${createRis(conference)}`);
    expect(collection.match(/^TY  - /gm)).toHaveLength(2);
    expect(collection.match(/^ER  -$/gm)).toHaveLength(2);
  });

  it("keeps missing fields omitted in each selected record", () => {
    const collection = createRisCollection([
      paper({
        title: "Record with missing fields",
        authors: [],
        abstract: null,
        year: null,
        venue: null,
        identifier: null,
        pdfUrl: null,
        officialUrl: null,
      }),
    ]);

    expect(collection).toContain("TI  - Record with missing fields");
    expect(collection).not.toMatch(/^AU  -\s*$/m);
    expect(collection).not.toMatch(/^AB  -\s*$/m);
    expect(collection).not.toMatch(/^PY  -\s*$/m);
    expect(collection).not.toMatch(/^DO  -\s*$/m);
    expect(collection).not.toMatch(/^ID  -\s*$/m);
    expect(collection).not.toMatch(/^UR  -\s*$/m);
  });

  it("uses the selected literature RIS filename", () => {
    expect(getRisCollectionFilename()).toBe("selected-literature.ris");
  });
});
