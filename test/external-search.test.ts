import { describe, expect, it } from "vitest";
import {
  buildExternalSearchUrl,
  EXTERNAL_SEARCH_SOURCES,
} from "../src/lib/external-search";

const queryParameterBySource = {
  cnki: "kw",
  wanfang: "q",
  springer: "query",
  "ieee-xplore": "queryText",
} as const;

describe("official external search URLs", () => {
  it.each([
    ["中文关键词", "人工智能"],
    ["英文关键词", "machine learning"],
    ["特殊字符关键词", "C++ & AI/ML? #模型"],
  ])("encodes %s for every official source", (_label, keyword) => {
    for (const { id } of EXTERNAL_SEARCH_SOURCES) {
      const url = new URL(buildExternalSearchUrl(id, keyword));
      const parameter = queryParameterBySource[id];

      expect(url.searchParams.get(parameter)).toBe(keyword);
      expect(url.hostname).toMatch(
        id === "cnki"
          ? /(^|\.)cnki\.net$/
          : id === "wanfang"
            ? /(^|\.)wanfangdata\.com\.cn$/
            : id === "springer"
              ? /(^|\.)springer\.com$/
              : /(^|\.)ieee\.org$/,
      );
      expect(url.href).not.toContain(keyword);
    }
  });

  it("does not turn special characters into extra query parameters", () => {
    const url = new URL(buildExternalSearchUrl("ieee-xplore", "A&B?C=D#E%F"));

    expect(url.searchParams.get("queryText")).toBe("A&B?C=D#E%F");
    expect(Array.from(url.searchParams.keys())).toEqual([
      "newsearch",
      "queryText",
    ]);
  });
});
