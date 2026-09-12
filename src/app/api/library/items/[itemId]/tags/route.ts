import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "../../../../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../../../../lib/supabase/server";
import { isUuid } from "../../../../../../lib/library/tag-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ItemTagRouteContext = {
  params: Promise<{ itemId: string }>;
};

export async function POST(
  request: Request,
  { params }: ItemTagRouteContext,
): Promise<Response> {
  try {
    const { itemId } = await params;
    if (!isUuid(itemId)) {
      return jsonError("文献条目标识无效", 400, "invalid_library_item");
    }

    const body = await request.json();
    const tagId = body?.tagId;
    if (typeof tagId !== "string" || !isUuid(tagId)) {
      return jsonError("标签标识无效", 400, "invalid_tag");
    }

    const user = await getCurrentUser();
    if (!user) {
      return jsonError("请先登录后再管理文献标签", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    const [item, tag] = await Promise.all([
      adminClient
        .from("library_items")
        .select("id")
        .eq("id", itemId)
        .eq("user_id", user.id)
        .maybeSingle(),
      adminClient
        .from("tags")
        .select("id")
        .eq("id", tagId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
    if (item.error) {
      throw item.error;
    }
    if (tag.error) {
      throw tag.error;
    }
    if (!item.data) {
      return jsonError("文献不在你的文献库中", 404, "library_item_not_found");
    }
    if (!tag.data) {
      return jsonError("标签不存在", 404, "tag_not_found");
    }

    const { data, error } = await adminClient
      .from("library_item_tags")
      .insert({ user_id: user.id, library_item_id: itemId, tag_id: tagId })
      .select("library_item_id, tag_id")
      .single();
    if (error) {
      if (error.code === "23505") {
        return jsonError("该文献已添加此标签", 409, "duplicate_item_tag");
      }
      throw error;
    }

    return NextResponse.json(
      { ok: true, itemId: data.library_item_id, tagId: data.tag_id },
      { status: 201 },
    );
  } catch {
    return jsonError(
      "添加文献标签失败，请稍后重试",
      500,
      "item_tag_add_failed",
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
