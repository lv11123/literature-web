import { describe, expect, it } from "vitest";
import { getSafeOfficialDetailUrl } from "../src/lib/papers/official-link";

const paper = (officialUrl: string | null) => ({
  officialUrl,
  sources: ["Crossref"],
});

describe("official detail links", () => {
  it("allows a source official HTTPS detail page", () => {
    expect(
      getSafeOfficialDetailUrl(
        paper("https://publisher.example/article/10.1000/example"),
      ),
    ).toBe("https://publisher.example/article/10.1000/example");
  });

  it.each([
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "http://publisher.example/article",
    "https://user:password@publisher.example/article",
    "https://publisher.example/article.pdf",
    "https://127.0.0.1/article",
    "https://169.254.169.254/latest/meta-data",
  ])("rejects an unsafe or non-detail official URL: %s", (officialUrl) => {
    expect(getSafeOfficialDetailUrl(paper(officialUrl))).toBeNull();
  });

  it("requires at least one source before creating an official link", () => {
    expect(
      getSafeOfficialDetailUrl({
        officialUrl: "https://publisher.example/article",
        sources: [],
      }),
    ).toBeNull();
  });
});
