import { beforeEach, describe, expect, it, vi } from "vitest";

const ids = {
  user: "10000000-0000-4000-8000-000000000001",
  root: "20000000-0000-4000-8000-000000000001",
  child: "20000000-0000-4000-8000-000000000002",
  grandchild: "20000000-0000-4000-8000-000000000003",
  siblingParent: "20000000-0000-4000-8000-000000000004",
};

const mocks = vi.hoisted(() => ({
  cookieClient: { auth: { getUser: vi.fn() } },
  adminClient: { from: vi.fn() },
  tagsTable: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("../src/lib/supabase/server", () => ({
  createSupabaseCookieClient: vi.fn(() => mocks.cookieClient),
}));

vi.mock("../src/lib/server/supabase", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.adminClient),
}));

import { POST } from "../src/app/api/library/tags/route";
import { DELETE, PATCH } from "../src/app/api/library/tags/[id]/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieClient.auth.getUser.mockResolvedValue({
    data: { user: { id: ids.user } },
  });
  mocks.adminClient.from.mockReturnValue(mocks.tagsTable);
});

function jsonRequest(body: unknown, method = "POST"): Request {
  return new Request("http://localhost/api/library/tags", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function routeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

function chain(result: { data: unknown; error: null | { code?: string } }) {
  const value: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order"]) {
    value[method] = vi.fn(() => value);
  }
  value.then = (
    resolve: (value: unknown) => unknown,
    reject: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(resolve, reject);
  value.maybeSingle = vi.fn().mockResolvedValue(result);
  value.single = vi.fn().mockResolvedValue(result);
  return value;
}

const allTags = [
  { id: ids.siblingParent, name: "上级", parent_id: null },
  { id: ids.root, name: "根标签", parent_id: ids.siblingParent },
  { id: ids.child, name: "子标签", parent_id: ids.root },
  { id: ids.grandchild, name: "孙标签", parent_id: ids.child },
];

describe("tag management routes", () => {
  it("creates a top-level tag for the authenticated user", async () => {
    const insertChain = chain({
      data: { id: ids.root, name: "人工智能", parent_id: null },
      error: null,
    });
    mocks.tagsTable.insert.mockReturnValue(insertChain);

    const response = await POST(jsonRequest({ name: " 人工智能 " }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      tag: { id: ids.root, name: "人工智能", parentId: null },
    });
    expect(mocks.tagsTable.insert).toHaveBeenCalledWith({
      user_id: ids.user,
      name: "人工智能",
      parent_id: null,
    });
  });

  it("renames a tag without changing its parent", async () => {
    const targetChain = chain({
      data: { id: ids.root, name: "旧名称", parent_id: null },
      error: null,
    });
    const updateChain = chain({
      data: { id: ids.root, name: "新名称", parent_id: null },
      error: null,
    });
    mocks.tagsTable.select.mockReturnValue(targetChain);
    mocks.tagsTable.update.mockReturnValue(updateChain);

    const response = await PATCH(
      jsonRequest({ name: "新名称" }, "PATCH"),
      routeContext(ids.root),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tag: { id: ids.root, name: "新名称", parentId: null },
    });
    expect(mocks.tagsTable.update).toHaveBeenCalledWith({ name: "新名称" });
  });

  it("rejects moving a tag below its own descendant", async () => {
    const targetChain = chain({
      data: { id: ids.root, name: "根标签", parent_id: null },
      error: null,
    });
    const parentChain = chain({
      data: { id: ids.grandchild },
      error: null,
    });
    const allTagsChain = chain({ data: allTags, error: null });
    mocks.tagsTable.select
      .mockReturnValueOnce(targetChain)
      .mockReturnValueOnce(parentChain)
      .mockReturnValueOnce(allTagsChain);

    const response = await PATCH(
      jsonRequest({ parentId: ids.grandchild }, "PATCH"),
      routeContext(ids.root),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "tag_cycle", message: "标签不能移动到自己的子标签下面" },
    });
    expect(mocks.tagsTable.update).not.toHaveBeenCalled();
  });

  it("requires an explicit child policy before deleting a parent tag", async () => {
    mocks.tagsTable.select.mockReturnValue(
      chain({ data: allTags, error: null }),
    );

    const response = await DELETE(
      jsonRequest({}, "DELETE"),
      routeContext(ids.root),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: "child_policy_required",
        message: "该标签包含子标签，请明确选择如何处理子标签",
      },
      childCount: 1,
    });
    expect(mocks.tagsTable.delete).not.toHaveBeenCalled();
  });

  it("moves direct children to the deleted tag's parent without deleting documents", async () => {
    const updateChain = chain({ data: null, error: null });
    const deleteChain = chain({ data: null, error: null });
    mocks.tagsTable.select.mockReturnValue(
      chain({ data: allTags, error: null }),
    );
    mocks.tagsTable.update.mockReturnValue(updateChain);
    mocks.tagsTable.delete.mockReturnValue(deleteChain);

    const response = await DELETE(
      jsonRequest({ childPolicy: "move-children" }, "DELETE"),
      routeContext(ids.root),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      deletedTagIds: [ids.root],
    });
    expect(mocks.tagsTable.update).toHaveBeenCalledWith({
      parent_id: ids.siblingParent,
    });
    expect(mocks.tagsTable.delete).toHaveBeenCalled();
    expect(mocks.adminClient.from).not.toHaveBeenCalledWith("library_items");
  });

  it("deletes the selected tag and its full subtree when explicitly requested", async () => {
    const deleteChain = chain({ data: null, error: null });
    mocks.tagsTable.select.mockReturnValue(
      chain({ data: allTags, error: null }),
    );
    mocks.tagsTable.delete.mockReturnValue(deleteChain);

    const response = await DELETE(
      jsonRequest({ childPolicy: "delete-subtree" }, "DELETE"),
      routeContext(ids.root),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      deletedTagIds: [ids.root, ids.child, ids.grandchild],
    });
    expect(mocks.tagsTable.update).not.toHaveBeenCalled();
  });
});
