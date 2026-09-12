import { NextResponse } from "next/server";
import {
  buildSavedSearch,
  SAVED_SEARCH_SELECT,
} from "../../../lib/saved-search-data";
import { parseSavedSearchInput } from "../../../lib/saved-search-validation";
import { createSupabaseServerClient } from "../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../lib/supabase/server";
import type { SavedSearchRow } from "../../../lib/saved-search-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError("请先登录后查看已保存检索", 401, "unauthorized");
    }

    const { data, error } = await createSupabaseServerClient()
      .from("saved_searches")
      .select(SAVED_SEARCH_SELECT)
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });
    if (error) {
      throw error;
    }

    return NextResponse.json({
      savedSearches: (data ?? []).map((row) =>
        buildSavedSearch(row as SavedSearchRow),
      ),
    });
  } catch {
    return jsonError(
      "读取已保存检索失败，请稍后重试",
      500,
      "saved_search_read_failed",
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const input = parseSavedSearchInput(await request.json());
    if (!input) {
      return jsonError("保存检索条件无效", 400, "invalid_saved_search");
    }

    const user = await getCurrentUser();
    if (!user) {
      return jsonError("请先登录后保存检索", 401, "unauthorized");
    }

    const { data, error } = await createSupabaseServerClient()
      .from("saved_searches")
      .insert({
        user_id: user.id,
        keyword: input.keyword,
        scope: input.scope,
        sources: input.sources,
        year_filter: input.year,
        open_access_filter: input.openAccess,
        sort: input.sort,
      })
      .select(SAVED_SEARCH_SELECT)
      .single();
    if (error) {
      throw error;
    }

    return NextResponse.json(
      { savedSearch: buildSavedSearch(data as SavedSearchRow) },
      { status: 201 },
    );
  } catch {
    return jsonError(
      "保存检索失败，请稍后重试",
      500,
      "saved_search_create_failed",
    );
  }
}

async function getCurrentUser() {
  const cookieClient = await createSupabaseCookieClient();
  const { data } = await cookieClient.auth.getUser();
  return data.user ?? null;
}

function jsonError(message: string, status: number, code: string): Response {
  return NextResponse.json({ error: { code, message } }, { status });
}
