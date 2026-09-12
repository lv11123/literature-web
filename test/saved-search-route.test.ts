import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookieClient: { auth: { getUser: vi.fn() } },
  adminClient: { from: vi.fn() },
  table: {
    select: vi.fn(),
    insert: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("../src/lib/supabase/server", () => ({
  createSupabaseCookieClient: vi.fn(() => mocks.cookieClient),
}));

vi.mock("../src/lib/server/supabase", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.adminClient),
}));

import { DELETE } from "../src/app/api/saved-searches/[id]/route";
import { GET, POST } from "../src/app/api/saved-searches/route";

const savedSearchRow = {
  id: "70000000-0000-4000-8000-000000000001",
  keyword: " 原语言 keyword ",
  scope: "fulltext",
  sources: ["OpenAlex", "arXiv"],
  year_filter: "all",
  open_access_filter: "open-only",
  sort: "citations",
  created_at: "2026-09-12T08:00:00.000Z",
  updated_at: "2026-09-12T08:00:00.000Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieClient.auth.getUser.mockResolvedValue({
    data: { user: { id: "user-1" } },
  });
  mocks.adminClient.from.mockReturnValue(mocks.table);
});

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/saved-searches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function configureGet(data: unknown[], error: unknown = null) {
  mocks.table.select.mockReturnValue({
    eq: vi.fn().mockReturnValue({
      order: vi.fn().mockResolvedValue({ data, error }),
    }),
  });
}

describe("saved search routes", () => {
  it("saves the original keyword and only the confirmed search filters", async () => {
    mocks.table.insert.mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi
          .fn()
          .mockResolvedValue({ data: savedSearchRow, error: null }),
      }),
    });

    const response = await POST(
      jsonRequest({
        keyword: " 原语言 keyword ",
        scope: "fulltext",
        sources: ["OpenAlex", "arXiv"],
        year: "all",
        openAccess: "open-only",
        sort: "citations",
        page: 4,
        pageSize: 20,
      }),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      savedSearch: {
        id: savedSearchRow.id,
        keyword: savedSearchRow.keyword,
        scope: "fulltext",
        sources: ["OpenAlex", "arXiv"],
        year: "all",
        openAccess: "open-only",
        sort: "citations",
        createdAt: savedSearchRow.created_at,
        updatedAt: savedSearchRow.updated_at,
      },
    });
    expect(mocks.table.insert).toHaveBeenCalledWith({
      user_id: "user-1",
      keyword: " 原语言 keyword ",
      scope: "fulltext",
      sources: ["OpenAlex", "arXiv"],
      year_filter: "all",
      open_access_filter: "open-only",
      sort: "citations",
    });
  });

  it("rejects blank keywords and unsupported filters", async () => {
    const response = await POST(
      jsonRequest({
        keyword: "   ",
        scope: "metadata",
        sources: ["OpenAlex"],
        year: "last-5-years",
        openAccess: "all",
        sort: "relevance",
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.adminClient.from).not.toHaveBeenCalled();
  });

  it("returns only the current user's saved searches", async () => {
    configureGet([savedSearchRow]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      savedSearches: [
        {
          id: savedSearchRow.id,
          keyword: savedSearchRow.keyword,
          scope: "fulltext",
          sources: ["OpenAlex", "arXiv"],
          year: "all",
          openAccess: "open-only",
          sort: "citations",
          createdAt: savedSearchRow.created_at,
          updatedAt: savedSearchRow.updated_at,
        },
      ],
    });
    expect(mocks.table.select).toHaveBeenCalledWith(
      "id, keyword, scope, sources, year_filter, open_access_filter, sort, created_at, updated_at",
    );
  });

  it("deletes a saved search only within the current user's rows", async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: { id: savedSearchRow.id },
      error: null,
    });
    const select = vi.fn().mockReturnValue({ maybeSingle });
    const secondUserFilter = vi.fn().mockReturnValue({ select });
    const firstUserFilter = vi.fn().mockReturnValue({
      eq: secondUserFilter,
    });
    mocks.table.delete.mockReturnValue({ eq: firstUserFilter });

    const response = await DELETE(new Request("http://localhost"), {
      params: Promise.resolve({ id: savedSearchRow.id }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      deletedId: savedSearchRow.id,
    });
    expect(firstUserFilter).toHaveBeenCalledWith("id", savedSearchRow.id);
    expect(secondUserFilter).toHaveBeenCalledWith("user_id", "user-1");
  });
});
