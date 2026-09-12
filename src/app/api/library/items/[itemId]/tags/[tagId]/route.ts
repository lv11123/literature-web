import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "../../../../../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../../../../../lib/supabase/server";
import { isUuid } from "../../../../../../../lib/library/tag-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ItemTagRouteContext = {
  params: Promise<{ itemId: string; tagId: string }>;
};

export async function DELETE(
  _request: Request,
  { params }: ItemTagRouteContext,
): Promise<Response> {
  try {
    const { itemId, tagId } = await params;
    if (!isUuid(itemId) || !isUuid(tagId)) {
      return jsonError("文献或标签标识无效", 400, "invalid_item_tag");
    }

    const user = await getCurrentUser();
    if (!user) {
      return jsonError("请先登录后再管理文献标签", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    const { data, error } = await adminClient
      .from("library_item_tags")
      .delete()
      .eq("user_id", user.id)
      .eq("library_item_id", itemId)
      .eq("tag_id", tagId)
      .select("library_item_id, tag_id")
      .maybeSingle();
    if (error) {
      throw error;
    }
    if (!data) {
      return jsonError("该文献尚未添加此标签", 404, "item_tag_not_found");
    }

    return NextResponse.json({ ok: true, itemId, tagId });
  } catch {
    return jsonError(
      "移除文献标签失败，请稍后重试",
      500,
      "item_tag_remove_failed",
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
