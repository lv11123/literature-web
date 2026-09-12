import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildOpenAlexUrl,
  mapOpenAlexWork,
  reconstructAbstract,
  searchOpenAlex,
} from "../src/lib/server/sources/openalex";

describe("OpenAlex client", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("builds a paginated URL with year and open-access filters", () => {
    vi.stubEnv("OPENALEX_API_KEY", "");

    const url = new URL(
      buildOpenAlexUrl({
        keyword: "multimodal models",
        year: { from: 2021, to: 2025 },
        openAccessOnly: true,
        page: 2,
      }),
    );

    expect(url.searchParams.get("search")).toBe("multimodal models");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("per-page")).toBe("20");
    expect(url.searchParams.get("filter")).toBe(
      "from_publication_date:2021-01-01,to_publication_date:2025-12-31,is_oa:true",
    );
    expect(url.searchParams.has("api_key")).toBe(false);
  });

  it("reads an API key only from the server environment", () => {
    vi.stubEnv("OPENALEX_API_KEY", "server-key");

    const url = new URL(buildOpenAlexUrl({ keyword: "paper", page: 1 }));

    expect(url.searchParams.get("api_key")).toBe("server-key");
  });

  it("converts an official work into a unified paper record", () => {
    const paper = mapOpenAlexWork({
      display_name: "Multimodal Large Language Models: A Survey",
      authorships: [
        { author: { display_name: "Yuan Li" } },
        { author: { display_name: "Yue Huang" } },
      ],
      abstract_inverted_index: { A: [0], survey: [2], paper: [1] },
      publication_year: 2024,
      primary_location: {
        source: { display_name: "ACM Computing Surveys" },
        landing_page_url: "https://doi.org/10.1145/example",
        pdf_url: "https://example.org/paper.pdf",
      },
      doi: "https://doi.org/10.1145/example",
      cited_by_count: 386,
      open_access: { is_oa: true },
      best_oa_location: { pdf_url: "https://arxiv.org/pdf/example" },
    });

    expect(paper).toEqual({
      title: "Multimodal Large Language Models: A Survey",
      authors: ["Yuan Li", "Yue Huang"],
      abstract: "A paper survey",
      year: 2024,
      venue: "ACM Computing Surveys",
      identifier: "10.1145/example",
      citationCount: 386,
      sources: ["OpenAlex"],
      openAccessStatus: "open",
      pdfUrl: "https://arxiv.org/pdf/example",
      officialUrl: "https://doi.org/10.1145/example",
    });
  });

  it("uses an injected mock response without making a network request", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        meta: { count: 1 },
        results: [{ display_name: "A paper" }],
      }),
    });

    const result = await searchOpenAlex(
      { keyword: "paper", openAccessOnly: false, page: 1 },
      fetchMock,
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.pageSize).toBe(20);
    expect(result.total).toBe(1);
    expect(result.papers[0]?.title).toBe("A paper");
  });

  it("reconstructs a missing abstract as null", () => {
    expect(reconstructAbstract(undefined)).toBeNull();
  });
});
