import { describe, expect, it } from "vitest";
import type { SearchRequest, SearchResponse } from "../src/types/search";

const request: SearchRequest = {
  keyword: "multimodal large language models",
  scope: "metadata",
  sources: ["OpenAlex", "Crossref", "arXiv"],
  year: "last-5-years",
  openAccess: "open-only",
  sort: "relevance",
  page: 1,
  pageSize: 20,
};

const response: SearchResponse = {
  papers: [],
  total: 0,
  page: 1,
  pageSize: 20,
  sources: {
    OpenAlex: { status: "success", error: null },
    Crossref: { status: "loading", error: null },
    arXiv: {
      status: "error",
      error: { code: "rate_limited", message: "暂时达到请求限制" },
    },
  },
};

describe("search contracts", () => {
  it("cover the confirmed request fields", () => {
    expect(request.pageSize).toBe(20);
    expect(request.scope).toBe("metadata");
    expect(request.sources).toHaveLength(3);
  });

  it("represent independent source and error states", () => {
    expect(response.sources.OpenAlex.status).toBe("success");
    expect(response.sources.arXiv.error?.code).toBe("rate_limited");
  });
});
