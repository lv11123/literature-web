import { describe, expect, it } from "vitest";
import type { PaperRecord } from "../src/types/paper";

const paper: PaperRecord = {
  title: "Multimodal Large Language Models: A Survey",
  authors: ["Yuan Li", "Yue Huang"],
  abstract: "A survey of multimodal large language models.",
  year: 2024,
  venue: "ACM Computing Surveys",
  identifier: "10.1145/example",
  citationCount: 386,
  sources: ["OpenAlex", "Crossref", "arXiv"],
  openAccessStatus: "open",
  pdfUrl: "https://arxiv.org/pdf/example",
  officialUrl: "https://doi.org/10.1145/example",
};

describe("PaperRecord", () => {
  it("accepts the PRD-confirmed unified paper fields", () => {
    expect(Object.keys(paper)).toHaveLength(11);
    expect(paper.sources).toContain("OpenAlex");
    expect(paper.openAccessStatus).toBe("open");
  });
});
