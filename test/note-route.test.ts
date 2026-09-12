import { beforeEach, describe, expect, it, vi } from "vitest";

const ids = {
  user: "10000000-0000-4000-8000-000000000001",
  item: "20000000-0000-4000-8000-000000000001",
};

const mocks = vi.hoisted(() => ({
  cookieClient: { auth: { getUser: vi.fn() } },
  adminClient: { from: vi.fn() },
  libraryItems: { select: vi.fn() },
  notes: { upsert: vi.fn() },
}));

vi.mock("../src/lib/supabase/server", () => ({
  createSupabaseCookieClient: vi.fn(() => mocks.cookieClient),
}));

vi.mock("../src/lib/server/supabase", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.adminClient),
}));

import { PUT } from "../src/app/api/library/items/[itemId]/note/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieClient.auth.getUser.mockResolvedValue({
    data: { user: { id: ids.user } },
  });
  mocks.adminClient.from.mockImplementation((table: string) => {
    if (table === "library_items") return mocks.libraryItems;
    if (table === "notes") return mocks.notes;
    throw new Error(`unexpected table ${table}`);
  });
});

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/library/items/item/note", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function context(itemId = ids.item) {
  return { params: Promise.resolve({ itemId }) };
}

function queryChain(result: {
  data: unknown;
  error: null | { code?: string };
}) {
  const value: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) {
    value[method] = vi.fn(() => value);
  }
  value.maybeSingle = vi.fn().mockResolvedValue(result);
  value.single = vi.fn().mockResolvedValue(result);
  return value;
}

describe("markdown note route", () => {
  it("upserts the current user's Markdown source without rendering it as HTML", async () => {
    const content = "# 研究笔记\n\n<script>alert('xss')</script>\n**重点**";
    mocks.libraryItems.select.mockReturnValue(
      queryChain({ data: { id: ids.item }, error: null }),
    );
    mocks.notes.upsert.mockReturnValue(
      queryChain({
        data: {
          library_item_id: ids.item,
          content,
          updated_at: "2026-09-12T10:00:00.000Z",
        },
        error: null,
      }),
    );

    const response = await PUT(jsonRequest({ content }), context());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      note: {
        libraryItemId: ids.item,
        content,
        updatedAt: "2026-09-12T10:00:00.000Z",
      },
    });
    expect(mocks.notes.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: ids.user,
        library_item_id: ids.item,
        content,
      }),
      { onConflict: "user_id,library_item_id" },
    );
  });

  it("accepts an empty note and rejects non-text content", async () => {
    mocks.libraryItems.select.mockReturnValue(
      queryChain({ data: { id: ids.item }, error: null }),
    );
    mocks.notes.upsert.mockReturnValue(
      queryChain({
        data: {
          library_item_id: ids.item,
          content: "",
          updated_at: "2026-09-12T10:00:00.000Z",
        },
        error: null,
      }),
    );

    const emptyResponse = await PUT(jsonRequest({ content: "" }), context());
    const invalidResponse = await PUT(jsonRequest({ content: 123 }), context());

    expect(emptyResponse.status).toBe(200);
    expect(invalidResponse.status).toBe(400);
    expect(await invalidResponse.json()).toEqual({
      error: { code: "invalid_note", message: "Markdown 笔记内容无效" },
    });
  });

  it("does not save a note for another user's library item", async () => {
    mocks.libraryItems.select.mockReturnValue(
      queryChain({ data: null, error: null }),
    );

    const response = await PUT(
      jsonRequest({ content: "private note" }),
      context(),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: "library_item_not_found",
        message: "文献不在你的文献库中",
      },
    });
    expect(mocks.notes.upsert).not.toHaveBeenCalled();
  });
});
