import { describe, expect, it } from "vitest";
import { matchesLibrarySearch } from "../src/lib/library/search";

describe("library search", () => {
  it("matches a Chinese keyword in the title", () => {
    expect(matchesLibrarySearch("机器学习", ["深度机器学习方法"])).toBe(true);
  });

  it("matches an English keyword in authors or notes", () => {
    expect(matchesLibrarySearch("alice", ["Graph search", "Alice Smith"])).toBe(
      true,
    );
    expect(
      matchesLibrarySearch("review", ["Graph search", "review later"]),
    ).toBe(true);
  });

  it("treats an empty or whitespace keyword as no filter", () => {
    expect(matchesLibrarySearch("", ["any record"])).toBe(true);
    expect(matchesLibrarySearch("   ", ["any record"])).toBe(true);
  });

  it("returns false when none of the searchable fields match", () => {
    expect(
      matchesLibrarySearch("recommendation", ["Graph search", "Alice"]),
    ).toBe(false);
  });
});
