import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildCrossrefUrl,
  mapCrossrefItem,
  searchCrossref,
} from "../src/lib/server/sources/crossref";

describe("Crossref client", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("builds a paginated URL with the server contact email and year filter", () => {
    vi.stubEnv("CROSSREF_MAILTO", "research@example.org");

    const url = new URL(
      buildCrossrefUrl({
        keyword: "multimodal models",
        year: { from: 2021, to: 2025 },
        page: 2,
      }),
    );

    expect(url.searchParams.get("query.bibliographic")).toBe(
      "multimodal models",
    );
    expect(url.searchParams.get("offset")).toBe("20");
    expect(url.searchParams.get("rows")).toBe("20");
    expect(url.searchParams.get("mailto")).toBe("research@example.org");
    expect(url.searchParams.get("filter")).toBe(
      "from-pub-date:2021-01-01,until-pub-date:2025-12-31",
    );
  });

  it("converts a Crossref item into a unified paper record", () => {
    const paper = mapCrossrefItem({
      title: ["Multimodal Large Language Models: A Survey"],
      author: [
        { given: "Yuan", family: "Li" },
        { given: "Yue", family: "Huang" },
      ],
      abstract: "<jats:p>A survey of multimodal models.</jats:p>",
      published: { "date-parts": [[2024, 4, 1]] },
      "container-title": ["ACM Computing Surveys"],
      DOI: "https://doi.org/10.1145/example",
      URL: "https://doi.org/10.1145/example",
      "is-referenced-by-count": 386,
      link: [
        {
          URL: "https://example.org/paper.pdf",
          "content-type": "application/pdf",
        },
      ],
    });

    expect(paper).toEqual({
      title: "Multimodal Large Language Models: A Survey",
      authors: ["Yuan Li", "Yue Huang"],
      abstract: "A survey of multimodal models.",
      year: 2024,
      venue: "ACM Computing Surveys",
      identifier: "10.1145/example",
      citationCount: 386,
      sources: ["Crossref"],
      openAccessStatus: "unknown",
      pdfUrl: null,
      officialUrl: "https://doi.org/10.1145/example",
    });
  });

  it("uses a mock response and sends the contact email in the request", async () => {
    vi.stubEnv("CROSSREF_MAILTO", "research@example.org");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        message: { "total-results": 1, items: [{ title: ["A paper"] }] },
      }),
    });

    const result = await searchCrossref(
      { keyword: "paper", page: 1 },
      fetchMock,
    );
    const request = fetchMock.mock.calls[0];

    expect(result.total).toBe(1);
    expect(result.pageSize).toBe(20);
    expect(result.papers[0]?.title).toBe("A paper");
    expect((request?.[1] as RequestInit).headers).toMatchObject({
      "User-Agent": "LiteratureWeb/0.1 (mailto:research@example.org)",
    });
  });

  it("requires the server contact email", () => {
    vi.stubEnv("CROSSREF_MAILTO", "");

    expect(() => buildCrossrefUrl({ keyword: "paper", page: 1 })).toThrow(
      "CROSSREF_MAILTO is not configured",
    );
  });
});
