import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "../../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../../lib/supabase/server";
import {
  normalizeNullableTagId,
  normalizeTagName,
} from "../../../../lib/library/tag-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json();
    const name = normalizeTagName(body?.name);
    const parentId = normalizeNullableTagId(body?.parentId ?? null);
    if (!name || parentId === undefined) {
      return jsonError("标签名称或父标签无效", 400, "invalid_tag");
    }

    const user = await getCurrentUser();
    if (!user) {
      return jsonError("请先登录后再管理标签", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    if (parentId) {
      const parent = await adminClient
        .from("tags")
        .select("id")
        .eq("id", parentId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (parent.error) {
        throw parent.error;
      }
      if (!parent.data) {
        return jsonError("父标签不存在", 400, "invalid_parent_tag");
      }
    }

    const { data, error } = await adminClient
      .from("tags")
      .insert({ user_id: user.id, name, parent_id: parentId })
      .select("id, name, parent_id")
      .single();
    if (error) {
      if (error.code === "23505") {
        return jsonError("同一层级下已存在同名标签", 409, "duplicate_tag");
      }
      throw error;
    }

    return NextResponse.json(
      { tag: { id: data.id, name: data.name, parentId: data.parent_id } },
      { status: 201 },
    );
  } catch {
    return jsonError("创建标签失败，请稍后重试", 500, "tag_create_failed");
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
