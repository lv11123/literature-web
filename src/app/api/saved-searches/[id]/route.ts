import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "../../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../../lib/supabase/server";
import { isUuid } from "../../../../lib/library/tag-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SavedSearchRouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(
  _request: Request,
  { params }: SavedSearchRouteContext,
): Promise<Response> {
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return jsonError("检索标识无效", 400, "invalid_saved_search");
    }

    const user = await getCurrentUser();
    if (!user) {
      return jsonError("请先登录后删除检索", 401, "unauthorized");
    }

    const { data, error } = await createSupabaseServerClient()
      .from("saved_searches")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id")
      .maybeSingle();
    if (error) {
      throw error;
    }
    if (!data) {
      return jsonError("已保存检索不存在", 404, "saved_search_not_found");
    }

    return NextResponse.json({ ok: true, deletedId: data.id });
  } catch {
    return jsonError(
      "删除已保存检索失败，请稍后重试",
      500,
      "saved_search_delete_failed",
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
