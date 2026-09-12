import { NextResponse } from "next/server";
import type { PaperRecord, SearchResultPaper } from "../../../types/paper";
import type { LibraryStatusFilter } from "../../../types/library";
import { buildLibraryResponse } from "./data";
import { createSupabaseServerClient } from "../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../lib/supabase/server";
import { buildStablePaperId } from "../../../lib/library/identity";
import { matchesLibrarySearch } from "../../../lib/library/search";
import { isUuid } from "../../../lib/library/tag-validation";
import {
  parseLibraryPaper,
  sanitizePaperRecord,
} from "../../../lib/library/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const READING_STATUS_FILTERS: LibraryStatusFilter[] = [
  "all",
  "unread",
  "reading",
  "read",
];
const MAX_LIBRARY_SEARCH_LENGTH = 2_000;

export async function GET(request: Request): Promise<Response> {
  try {
    const searchParams = new URL(request.url).searchParams;
    const filter = searchParams.get("readingStatus") ?? "all";
    const tagId = searchParams.get("tagId") ?? "";
    const keyword = searchParams.get("keyword") ?? "";
    if (keyword.length > MAX_LIBRARY_SEARCH_LENGTH) {
      return jsonError("文献库搜索关键词过长", 400, "invalid_library_search");
    }
    if (!READING_STATUS_FILTERS.includes(filter as LibraryStatusFilter)) {
      return jsonError("阅读状态筛选无效", 400, "invalid_reading_status");
    }
    if (tagId && !isUuid(tagId)) {
      return jsonError("标签标识无效", 400, "invalid_tag");
    }

    const cookieClient = await createSupabaseCookieClient();
    const { data: userData } = await cookieClient.auth.getUser();
    const user = userData.user;
    if (!user) {
      return jsonError("请先登录后再查看文献库", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    let taggedItemIds: string[] | null = null;
    if (tagId) {
      const tag = await adminClient
        .from("tags")
        .select("id")
        .eq("id", tagId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (tag.error) {
        throw tag.error;
      }
      if (!tag.data) {
        return jsonError("标签不存在", 404, "tag_not_found");
      }

      const tagItems = await adminClient
        .from("library_item_tags")
        .select("library_item_id")
        .eq("user_id", user.id)
        .eq("tag_id", tagId);
      if (tagItems.error) {
        throw tagItems.error;
      }
      taggedItemIds = (tagItems.data ?? []).map((row) => row.library_item_id);
    }

    let itemRows: LibraryItemRow[] = [];
    if (taggedItemIds === null || taggedItemIds.length > 0) {
      let itemQuery = adminClient
        .from("library_items")
        .select("id, paper_id, reading_status, created_at, updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });
      if (filter !== "all") {
        itemQuery = itemQuery.eq("reading_status", filter);
      }
      if (taggedItemIds !== null) {
        itemQuery = itemQuery.in("id", taggedItemIds);
      }

      const result = await itemQuery;
      if (result.error) {
        throw result.error;
      }
      itemRows = (result.data ?? []) as LibraryItemRow[];
    }

    const libraryItems = itemRows;
    if (libraryItems.length === 0) {
      const { data: tagRows, error: tagError } = await adminClient
        .from("tags")
        .select("id, name, parent_id")
        .eq("user_id", user.id)
        .order("name");
      if (tagError) {
        throw tagError;
      }
      return NextResponse.json(
        buildLibraryResponse(libraryItems, [], [], [], tagRows ?? [], []),
      );
    }

    const paperIds = libraryItems.map((item) => item.paper_id);
    const itemIds = libraryItems.map((item) => item.id);
    const [papers, sources, itemTags, tags, notes] = await Promise.all([
      adminClient
        .from("papers")
        .select(
          "id, title, authors, abstract, year, venue, identifier, citation_count, open_access_status, pdf_url, official_url",
        )
        .in("id", paperIds),
      adminClient
        .from("paper_sources")
        .select("paper_id, source")
        .in("paper_id", paperIds),
      adminClient
        .from("library_item_tags")
        .select("library_item_id, tag_id")
        .eq("user_id", user.id)
        .in("library_item_id", itemIds),
      adminClient
        .from("tags")
        .select("id, name, parent_id")
        .eq("user_id", user.id)
        .order("name"),
      adminClient
        .from("notes")
        .select("library_item_id, content, updated_at")
        .eq("user_id", user.id)
        .in("library_item_id", itemIds),
    ]);

    for (const result of [papers, sources, itemTags, tags, notes]) {
      if (result.error) {
        throw result.error;
      }
    }

    const papersById = new Map(
      (papers.data ?? []).map((paper) => [paper.id, paper]),
    );
    const notesByItemId = new Map(
      (notes.data ?? []).map((note) => [note.library_item_id, note]),
    );
    const filteredLibraryItems = libraryItems.filter((item) => {
      const paper = papersById.get(item.paper_id);
      const note = notesByItemId.get(item.id);
      return matchesLibrarySearch(keyword, [
        paper?.title,
        ...(paper?.authors ?? []),
        note?.content,
      ]);
    });

    return NextResponse.json(
      buildLibraryResponse(
        filteredLibraryItems,
        papers.data ?? [],
        sources.data ?? [],
        itemTags.data ?? [],
        tags.data ?? [],
        notes.data ?? [],
      ),
    );
  } catch {
    return jsonError("读取文献库失败，请稍后重试", 500, "library_read_failed");
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json();
    const paper = parseLibraryPaper(body?.paper);
    if (!paper) {
      return jsonError("请求中的文献记录无效", 400, "invalid_paper");
    }

    const cookieClient = await createSupabaseCookieClient();
    const { data: userData } = await cookieClient.auth.getUser();
    const user = userData.user;
    if (!user) {
      return jsonError("请先登录后再加入文献库", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    const normalizedPaper = sanitizePaperRecord(paper);
    const paperId = buildStablePaperId(normalizedPaper);

    const existingItem = await adminClient
      .from("library_items")
      .select("id")
      .eq("user_id", user.id)
      .eq("paper_id", paperId)
      .maybeSingle();

    if (existingItem.error) {
      throw existingItem.error;
    }
    if (existingItem.data) {
      return jsonError("该文献已在你的文献库中", 409, "duplicate_library_item");
    }

    const { error: paperError } = await adminClient.from("papers").upsert(
      {
        id: paperId,
        title: normalizedPaper.title,
        authors: normalizedPaper.authors,
        abstract: normalizedPaper.abstract,
        year: normalizedPaper.year,
        venue: normalizedPaper.venue,
        identifier: normalizedPaper.identifier,
        citation_count: normalizedPaper.citationCount,
        open_access_status: normalizedPaper.openAccessStatus,
        pdf_url: normalizedPaper.pdfUrl,
        official_url: normalizedPaper.officialUrl,
      },
      { onConflict: "id" },
    );
    if (paperError) {
      throw paperError;
    }

    const sourceRows = buildSourceRows(paper, normalizedPaper, paperId);
    const { error: sourceError } = await adminClient
      .from("paper_sources")
      .upsert(sourceRows, { onConflict: "paper_id,source" });
    if (sourceError) {
      throw sourceError;
    }

    const { data: libraryItem, error: libraryError } = await adminClient
      .from("library_items")
      .insert({ user_id: user.id, paper_id: paperId })
      .select("id, paper_id")
      .single();

    if (libraryError) {
      if (libraryError.code === "23505") {
        return jsonError(
          "该文献已在你的文献库中",
          409,
          "duplicate_library_item",
        );
      }
      throw libraryError;
    }

    return NextResponse.json(
      {
        ok: true,
        libraryItemId: libraryItem.id,
        paperId: libraryItem.paper_id,
      },
      { status: 201 },
    );
  } catch {
    return jsonError("加入文献库失败，请稍后重试", 500, "library_save_failed");
  }
}

function buildSourceRows(
  originalPaper: SearchResultPaper,
  normalizedPaper: PaperRecord,
  paperId: string,
) {
  const sourceRecords = originalPaper.sourceRecords ?? [];
  const rows = new Map<string, PaperRecord>();

  for (const record of sourceRecords) {
    const normalizedRecord = sanitizePaperRecord(record);
    for (const source of normalizedRecord.sources) {
      rows.set(source, {
        ...normalizedRecord,
        sources: [source],
      });
    }
  }

  for (const source of normalizedPaper.sources) {
    if (!rows.has(source)) {
      rows.set(source, { ...normalizedPaper, sources: [source] });
    }
  }

  return Array.from(rows, ([source, sourceRecord]) => ({
    paper_id: paperId,
    source,
    source_record: sourceRecord,
  }));
}

function jsonError(message: string, status: number, code: string): Response {
  return NextResponse.json({ error: { code, message } }, { status });
}

type LibraryItemRow = {
  id: string;
  paper_id: string;
  reading_status: "unread" | "reading" | "read";
  created_at: string;
  updated_at: string;
};
