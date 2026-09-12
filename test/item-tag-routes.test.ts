import { beforeEach, describe, expect, it, vi } from "vitest";

const ids = {
  user: "10000000-0000-4000-8000-000000000001",
  item: "20000000-0000-4000-8000-000000000001",
  tag: "30000000-0000-4000-8000-000000000001",
};

const mocks = vi.hoisted(() => ({
  cookieClient: { auth: { getUser: vi.fn() } },
  adminClient: { from: vi.fn() },
  libraryItems: { select: vi.fn() },
  tags: { select: vi.fn() },
  itemTags: { insert: vi.fn(), delete: vi.fn() },
}));

vi.mock("../src/lib/supabase/server", () => ({
  createSupabaseCookieClient: vi.fn(() => mocks.cookieClient),
}));

vi.mock("../src/lib/server/supabase", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.adminClient),
}));

import { POST } from "../src/app/api/library/items/[itemId]/tags/route";
import { DELETE } from "../src/app/api/library/items/[itemId]/tags/[tagId]/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieClient.auth.getUser.mockResolvedValue({
    data: { user: { id: ids.user } },
  });
  mocks.adminClient.from.mockImplementation((table: string) => {
    if (table === "library_items") return mocks.libraryItems;
    if (table === "tags") return mocks.tags;
    if (table === "library_item_tags") return mocks.itemTags;
    throw new Error(`unexpected table ${table}`);
  });
});

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/library/items/item/tags", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function addContext() {
  return { params: Promise.resolve({ itemId: ids.item }) };
}

function removeContext() {
  return { params: Promise.resolve({ itemId: ids.item, tagId: ids.tag }) };
}

function chain(result: { data: unknown; error: null | { code?: string } }) {
  const value: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) {
    value[method] = vi.fn(() => value);
  }
  value.maybeSingle = vi.fn().mockResolvedValue(result);
  value.single = vi.fn().mockResolvedValue(result);
  return value;
}

describe("library item tag routes", () => {
  it("adds an owned tag to an owned library item", async () => {
    mocks.libraryItems.select.mockReturnValue(
      chain({ data: { id: ids.item }, error: null }),
    );
    mocks.tags.select.mockReturnValue(
      chain({ data: { id: ids.tag }, error: null }),
    );
    mocks.itemTags.insert.mockReturnValue(
      chain({
        data: { library_item_id: ids.item, tag_id: ids.tag },
        error: null,
      }),
    );

    const response = await POST(jsonRequest({ tagId: ids.tag }), addContext());

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      ok: true,
      itemId: ids.item,
      tagId: ids.tag,
    });
    expect(mocks.itemTags.insert).toHaveBeenCalledWith({
      user_id: ids.user,
      library_item_id: ids.item,
      tag_id: ids.tag,
    });
  });

  it("does not add a tag to a library item outside the current user", async () => {
    mocks.libraryItems.select.mockReturnValue(
      chain({ data: null, error: null }),
    );
    mocks.tags.select.mockReturnValue(
      chain({ data: { id: ids.tag }, error: null }),
    );

    const response = await POST(jsonRequest({ tagId: ids.tag }), addContext());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: "library_item_not_found",
        message: "文献不在你的文献库中",
      },
    });
    expect(mocks.itemTags.insert).not.toHaveBeenCalled();
  });

  it("reports a duplicate item-tag relationship without creating another", async () => {
    mocks.libraryItems.select.mockReturnValue(
      chain({ data: { id: ids.item }, error: null }),
    );
    mocks.tags.select.mockReturnValue(
      chain({ data: { id: ids.tag }, error: null }),
    );
    mocks.itemTags.insert.mockReturnValue(
      chain({ data: null, error: { code: "23505" } }),
    );

    const response = await POST(jsonRequest({ tagId: ids.tag }), addContext());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: "duplicate_item_tag",
        message: "该文献已添加此标签",
      },
    });
  });

  it("removes only the selected item-tag relationship", async () => {
    mocks.itemTags.delete.mockReturnValue(
      chain({
        data: { library_item_id: ids.item, tag_id: ids.tag },
        error: null,
      }),
    );

    const response = await DELETE(
      new Request("http://localhost/api/library/items/item/tags/tag", {
        method: "DELETE",
      }),
      removeContext(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      itemId: ids.item,
      tagId: ids.tag,
    });
    expect(mocks.itemTags.delete).toHaveBeenCalledTimes(1);
    expect(mocks.adminClient.from).not.toHaveBeenCalledWith("library_items");
    expect(mocks.adminClient.from).not.toHaveBeenCalledWith("papers");
  });
});
