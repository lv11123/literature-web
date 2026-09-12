import { NextResponse } from "next/server";
import type { LibraryReadingStatus } from "../../../../../types/library";
import { isUuid } from "../../../../../lib/library/tag-validation";
import { createSupabaseServerClient } from "../../../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../../../lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const READING_STATUSES: LibraryReadingStatus[] = ["unread", "reading", "read"];

type LibraryItemRouteContext = {
  params: Promise<{ itemId: string }>;
};

export async function PATCH(
  request: Request,
  { params }: LibraryItemRouteContext,
): Promise<Response> {
  try {
    const { itemId } = await params;
    if (!isUuid(itemId)) {
      return jsonError("文献条目标识无效", 400, "invalid_library_item");
    }

    const body = await request.json();
    const readingStatus = body?.readingStatus;
    if (!isReadingStatus(readingStatus)) {
      return jsonError("阅读状态无效", 400, "invalid_reading_status");
    }

    const cookieClient = await createSupabaseCookieClient();
    const { data: userData } = await cookieClient.auth.getUser();
    const user = userData.user;
    if (!user) {
      return jsonError("请先登录后再修改阅读状态", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    const { data, error } = await adminClient
      .from("library_items")
      .update({
        reading_status: readingStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", itemId)
      .eq("user_id", user.id)
      .select("id, reading_status, updated_at")
      .maybeSingle();
    if (error) {
      throw error;
    }
    if (!data) {
      return jsonError("文献不在你的文献库中", 404, "library_item_not_found");
    }

    return NextResponse.json({
      item: {
        id: data.id,
        readingStatus: data.reading_status,
        updatedAt: data.updated_at,
      },
    });
  } catch {
    return jsonError(
      "修改阅读状态失败，请稍后重试",
      500,
      "reading_status_update_failed",
    );
  }
}

function isReadingStatus(value: unknown): value is LibraryReadingStatus {
  return READING_STATUSES.includes(value as LibraryReadingStatus);
}

function jsonError(message: string, status: number, code: string): Response {
  return NextResponse.json({ error: { code, message } }, { status });
}
