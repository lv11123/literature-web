import { beforeEach, describe, expect, it, vi } from "vitest";

const ids = {
  user: "10000000-0000-4000-8000-000000000001",
  item: "20000000-0000-4000-8000-000000000001",
  paper: "30000000-0000-4000-8000-000000000001",
  tag: "40000000-0000-4000-8000-000000000001",
};

const mocks = vi.hoisted(() => ({
  cookieClient: { auth: { getUser: vi.fn() } },
  adminClient: { from: vi.fn() },
  tables: {
    tags: { select: vi.fn() },
    itemTags: { select: vi.fn() },
    libraryItems: { select: vi.fn() },
    papers: { select: vi.fn() },
    sources: { select: vi.fn() },
    notes: { select: vi.fn() },
  },
}));

vi.mock("../src/lib/supabase/server", () => ({
  createSupabaseCookieClient: vi.fn(() => mocks.cookieClient),
}));

vi.mock("../src/lib/server/supabase", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.adminClient),
}));

import { GET } from "../src/app/api/library/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieClient.auth.getUser.mockResolvedValue({
    data: { user: { id: ids.user } },
  });
  mocks.adminClient.from.mockImplementation((table: string) => {
    if (table === "tags") return mocks.tables.tags;
    if (table === "library_item_tags") return mocks.tables.itemTags;
    if (table === "library_items") return mocks.tables.libraryItems;
    if (table === "papers") return mocks.tables.papers;
    if (table === "paper_sources") return mocks.tables.sources;
    if (table === "notes") return mocks.tables.notes;
    throw new Error(`unexpected table ${table}`);
  });
});

function queryChain(result: { data: unknown; error: null }) {
  const value: Record<string, ReturnType<typeof vi.fn>> & {
    then?: unknown;
    maybeSingle?: ReturnType<typeof vi.fn>;
  } = {};
  for (const method of ["select", "eq", "in", "order"]) {
    value[method] = vi.fn(() => value);
  }
  value.then = vi.fn(
    (
      resolve: (resolved: typeof result) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(resolve, reject),
  );
  value.maybeSingle = vi.fn().mockResolvedValue(result);
  return value;
}

describe("library tag filtering", () => {
  it("rejects an oversized library search keyword before reading user data", async () => {
    const response = await GET(
      new Request(`http://localhost/api/library?keyword=${"a".repeat(2_001)}`),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: "invalid_library_search",
        message: "文献库搜索关键词过长",
      },
    });
    expect(mocks.cookieClient.auth.getUser).not.toHaveBeenCalled();
  });

  it("rejects an invalid tag identifier before reading user data", async () => {
    const response = await GET(
      new Request("http://localhost/api/library?tagId=not-a-uuid"),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "invalid_tag", message: "标签标识无效" },
    });
    expect(mocks.cookieClient.auth.getUser).not.toHaveBeenCalled();
  });

  it("combines the selected tag and reading status for the current user", async () => {
    const tagLookup = queryChain({ data: { id: ids.tag }, error: null });
    const tagList = queryChain({
      data: [{ id: ids.tag, name: "机器学习", parent_id: null }],
      error: null,
    });
    const filterRelations = queryChain({
      data: [{ library_item_id: ids.item }],
      error: null,
    });
    const itemRelations = queryChain({
      data: [{ library_item_id: ids.item, tag_id: ids.tag }],
      error: null,
    });
    const itemQuery = queryChain({
      data: [
        {
          id: ids.item,
          paper_id: ids.paper,
          reading_status: "reading",
          created_at: "2026-09-12T00:00:00.000Z",
          updated_at: "2026-09-12T01:00:00.000Z",
        },
      ],
      error: null,
    });
    mocks.tables.tags.select
      .mockReturnValueOnce(tagLookup)
      .mockReturnValueOnce(tagList);
    mocks.tables.itemTags.select
      .mockReturnValueOnce(filterRelations)
      .mockReturnValueOnce(itemRelations);
    mocks.tables.libraryItems.select.mockReturnValue(itemQuery);
    mocks.tables.papers.select.mockReturnValue(
      queryChain({
        data: [
          {
            id: ids.paper,
            title: "Tagged paper",
            authors: ["A. Author"],
            abstract: null,
            year: 2026,
            venue: null,
            identifier: null,
            citation_count: 0,
            open_access_status: "unknown",
            pdf_url: null,
            official_url: null,
          },
        ],
        error: null,
      }),
    );
    mocks.tables.sources.select.mockReturnValue(
      queryChain({
        data: [{ paper_id: ids.paper, source: "OpenAlex" }],
        error: null,
      }),
    );
    mocks.tables.notes.select.mockReturnValue(
      queryChain({ data: [], error: null }),
    );

    const response = await GET(
      new Request(
        `http://localhost/api/library?readingStatus=reading&tagId=${ids.tag}`,
      ),
    );

    expect(response.status).toBe(200);
    expect(itemQuery.eq).toHaveBeenCalledWith("user_id", ids.user);
    expect(itemQuery.eq).toHaveBeenCalledWith("reading_status", "reading");
    expect(itemQuery.in).toHaveBeenCalledWith("id", [ids.item]);
    expect(filterRelations.eq).toHaveBeenCalledWith("tag_id", ids.tag);
    expect(await response.json()).toMatchObject({
      items: [{ id: ids.item, tags: [ids.tag] }],
      tags: [{ id: ids.tag, name: "机器学习", parentId: null }],
    });
  });
});
