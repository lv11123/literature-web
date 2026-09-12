import { beforeEach, describe, expect, it, vi } from "vitest";

const ids = {
  user: "10000000-0000-4000-8000-000000000001",
  item: "20000000-0000-4000-8000-000000000001",
};

const mocks = vi.hoisted(() => ({
  cookieClient: { auth: { getUser: vi.fn() } },
  adminClient: { from: vi.fn() },
  libraryItems: { update: vi.fn() },
}));

vi.mock("../src/lib/supabase/server", () => ({
  createSupabaseCookieClient: vi.fn(() => mocks.cookieClient),
}));

vi.mock("../src/lib/server/supabase", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.adminClient),
}));

import { PATCH } from "../src/app/api/library/items/[itemId]/route";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieClient.auth.getUser.mockResolvedValue({
    data: { user: { id: ids.user } },
  });
  mocks.adminClient.from.mockReturnValue(mocks.libraryItems);
});

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/library/items/item", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function context(itemId = ids.item) {
  return { params: Promise.resolve({ itemId }) };
}

function updateChain(result: {
  data: unknown;
  error: null | { code?: string };
}) {
  const value: Record<string, unknown> = {};
  for (const method of ["eq", "select"]) {
    value[method] = vi.fn(() => value);
  }
  value.maybeSingle = vi.fn().mockResolvedValue(result);
  return value;
}

describe("reading status route", () => {
  it("updates one owned item to each supported reading status", async () => {
    const chain = updateChain({
      data: {
        id: ids.item,
        reading_status: "reading",
        updated_at: "2026-09-12T10:00:00.000Z",
      },
      error: null,
    });
    mocks.libraryItems.update.mockReturnValue(chain);

    const response = await PATCH(
      jsonRequest({ readingStatus: "reading" }),
      context(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      item: {
        id: ids.item,
        readingStatus: "reading",
        updatedAt: "2026-09-12T10:00:00.000Z",
      },
    });
    expect(mocks.libraryItems.update).toHaveBeenCalledWith(
      expect.objectContaining({ reading_status: "reading" }),
    );
    expect(chain.eq).toHaveBeenCalledWith("id", ids.item);
    expect(chain.eq).toHaveBeenCalledWith("user_id", ids.user);
  });

  it("rejects states outside unread, reading and read", async () => {
    const response = await PATCH(
      jsonRequest({ readingStatus: "paused" }),
      context(),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: "invalid_reading_status", message: "阅读状态无效" },
    });
    expect(mocks.adminClient.from).not.toHaveBeenCalled();
  });

  it("does not update another user's library item", async () => {
    mocks.libraryItems.update.mockReturnValue(
      updateChain({ data: null, error: null }),
    );

    const response = await PATCH(
      jsonRequest({ readingStatus: "read" }),
      context(),
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: {
        code: "library_item_not_found",
        message: "文献不在你的文献库中",
      },
    });
  });
});
