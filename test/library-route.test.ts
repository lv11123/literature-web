import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: {
    getUser: vi.fn(),
  },
  cookieClient: { auth: { getUser: vi.fn() } },
  adminClient: {
    from: vi.fn(),
  },
  tables: {
    libraryItems: {
      select: vi.fn(),
      insert: vi.fn(),
    },
    papers: { upsert: vi.fn() },
    paperSources: { upsert: vi.fn() },
  },
}));

vi.mock("../src/lib/supabase/server", () => ({
  createSupabaseCookieClient: vi.fn(() => mocks.cookieClient),
}));

vi.mock("../src/lib/server/supabase", () => ({
  createSupabaseServerClient: vi.fn(() => mocks.adminClient),
}));

import { POST } from "../src/app/api/library/route";

const paper = {
  title: "Saved metadata paper",
  authors: ["A. Author"],
  abstract: "Only metadata is submitted.",
  year: 2025,
  venue: "Example Journal",
  identifier: "10.1000/saved-metadata",
  citationCount: 12,
  sources: ["OpenAlex", "Crossref"],
  openAccessStatus: "open",
  pdfUrl: "https://example.test/paper.pdf",
  officialUrl: "https://doi.org/10.1000/saved-metadata",
  sourceRecords: [
    {
      title: "Saved metadata paper",
      authors: ["A. Author"],
      abstract: "OpenAlex record.",
      year: 2025,
      venue: "Example Journal",
      identifier: "10.1000/saved-metadata",
      citationCount: 12,
      sources: ["OpenAlex"],
      openAccessStatus: "open",
      pdfUrl: "https://example.test/paper.pdf",
      officialUrl: "https://doi.org/10.1000/saved-metadata",
    },
  ],
};

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  vi.clearAllMocks();

  mocks.cookieClient.auth.getUser.mockResolvedValue({
    data: { user: { id: "user-1" } },
  });
  mocks.tables.libraryItems.select.mockReturnValue({
    eq: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      }),
    }),
  });
  mocks.tables.papers.upsert.mockResolvedValue({ error: null });
  mocks.tables.paperSources.upsert.mockResolvedValue({ error: null });
  mocks.tables.libraryItems.insert.mockReturnValue({
    select: vi.fn().mockReturnValue({
      single: vi.fn().mockResolvedValue({
        data: { id: "library-item-1", paper_id: "paper-1" },
        error: null,
      }),
    }),
  });
  mocks.adminClient.from.mockImplementation((table: string) => {
    if (table === "library_items") return mocks.tables.libraryItems;
    if (table === "papers") return mocks.tables.papers;
    if (table === "paper_sources") return mocks.tables.paperSources;
    throw new Error(`unexpected table ${table}`);
  });
});

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/library", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("library save route", () => {
  it("requires an authenticated user", async () => {
    mocks.cookieClient.auth.getUser.mockResolvedValue({ data: { user: null } });

    const response = await POST(jsonRequest({ paper }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "unauthorized", message: "请先登录后再加入文献库" },
    });
    expect(mocks.adminClient.from).not.toHaveBeenCalled();
  });

  it("stores metadata, source records and URL strings without downloading a PDF", async () => {
    const response = await POST(jsonRequest({ paper }));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      ok: true,
      libraryItemId: "library-item-1",
      paperId: "paper-1",
    });

    const paperPayload = mocks.tables.papers.upsert.mock.calls[0][0];
    expect(paperPayload.pdf_url).toBe("https://example.test/paper.pdf");
    expect(paperPayload).not.toHaveProperty("pdf");
    expect(paperPayload).not.toHaveProperty("pdf_content");

    const sourcePayload = mocks.tables.paperSources.upsert.mock.calls[0][0];
    expect(sourcePayload).toHaveLength(2);
    expect(sourcePayload[0]).toMatchObject({
      source: "OpenAlex",
      source_record: {
        title: "Saved metadata paper",
        pdfUrl: "https://example.test/paper.pdf",
      },
    });
    expect(mocks.tables.libraryItems.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: "user-1" }),
    );
  });

  it("returns a clear duplicate response without inserting another library item", async () => {
    mocks.tables.libraryItems.select.mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { id: "existing-item" },
            error: null,
          }),
        }),
      }),
    });

    const response = await POST(jsonRequest({ paper }));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: {
        code: "duplicate_library_item",
        message: "该文献已在你的文献库中",
      },
    });
    expect(mocks.tables.papers.upsert).not.toHaveBeenCalled();
    expect(mocks.tables.paperSources.upsert).not.toHaveBeenCalled();
    expect(mocks.tables.libraryItems.insert).not.toHaveBeenCalled();
  });
});
