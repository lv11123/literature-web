import { NextResponse } from "next/server";
import { isUuid } from "../../../../../../lib/library/tag-validation";
import { normalizeMarkdownNote } from "../../../../../../lib/library/markdown-note";
import { createSupabaseServerClient } from "../../../../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../../../../lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type NoteRouteContext = {
  params: Promise<{ itemId: string }>;
};

export async function PUT(
  request: Request,
  { params }: NoteRouteContext,
): Promise<Response> {
  try {
    const { itemId } = await params;
    if (!isUuid(itemId)) {
      return jsonError("文献条目标识无效", 400, "invalid_library_item");
    }

    const body = await request.json();
    const content = normalizeMarkdownNote(body?.content);
    if (content === null) {
      return jsonError("Markdown 笔记内容无效", 400, "invalid_note");
    }

    const cookieClient = await createSupabaseCookieClient();
    const { data: userData } = await cookieClient.auth.getUser();
    const user = userData.user;
    if (!user) {
      return jsonError("请先登录后再保存笔记", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    const item = await adminClient
      .from("library_items")
      .select("id")
      .eq("id", itemId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (item.error) {
      throw item.error;
    }
    if (!item.data) {
      return jsonError("文献不在你的文献库中", 404, "library_item_not_found");
    }

    const { data, error } = await adminClient
      .from("notes")
      .upsert(
        {
          user_id: user.id,
          library_item_id: itemId,
          content,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,library_item_id" },
      )
      .select("library_item_id, content, updated_at")
      .single();
    if (error) {
      throw error;
    }

    return NextResponse.json({
      note: {
        libraryItemId: data.library_item_id,
        content: data.content,
        updatedAt: data.updated_at,
      },
    });
  } catch {
    return jsonError(
      "保存 Markdown 笔记失败，请稍后重试",
      500,
      "note_save_failed",
    );
  }
}

function jsonError(message: string, status: number, code: string): Response {
  return NextResponse.json({ error: { code, message } }, { status });
}
