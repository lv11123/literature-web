import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "../../../../../lib/server/supabase";
import { createSupabaseCookieClient } from "../../../../../lib/supabase/server";
import {
  collectDescendantTagIds,
  isTagDeletePolicy,
  isUuid,
  normalizeNullableTagId,
  normalizeTagName,
} from "../../../../../lib/library/tag-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TagRouteContext = {
  params: Promise<{ id: string }>;
};

type TagRow = {
  id: string;
  name: string;
  parent_id: string | null;
};

export async function PATCH(
  request: Request,
  { params }: TagRouteContext,
): Promise<Response> {
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return jsonError("标签标识无效", 400, "invalid_tag");
    }

    const body = await request.json();
    const hasName = Object.prototype.hasOwnProperty.call(body, "name");
    const hasParent = Object.prototype.hasOwnProperty.call(body, "parentId");
    if (!hasName && !hasParent) {
      return jsonError("没有要修改的标签字段", 400, "empty_tag_update");
    }

    const name = hasName ? normalizeTagName(body.name) : undefined;
    const parentId = hasParent
      ? normalizeNullableTagId(body.parentId)
      : undefined;
    if ((hasName && !name) || (hasParent && parentId === undefined)) {
      return jsonError("标签名称或父标签无效", 400, "invalid_tag");
    }

    const user = await getCurrentUser();
    if (!user) {
      return jsonError("请先登录后再管理标签", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    const target = await adminClient
      .from("tags")
      .select("id, name, parent_id")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (target.error) {
      throw target.error;
    }
    if (!target.data) {
      return jsonError("标签不存在", 404, "tag_not_found");
    }

    if (hasParent && parentId !== target.data.parent_id) {
      if (parentId === id) {
        return jsonError("标签不能移动到自身下面", 400, "tag_cycle");
      }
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

      const { data: allTags, error: allTagsError } = await adminClient
        .from("tags")
        .select("id, parent_id")
        .eq("user_id", user.id);
      if (allTagsError) {
        throw allTagsError;
      }
      const descendants = collectDescendantTagIds(allTags ?? [], id);
      if (parentId && descendants.includes(parentId)) {
        return jsonError("标签不能移动到自己的子标签下面", 400, "tag_cycle");
      }
    }

    const updates: { name?: string; parent_id?: string | null } = {};
    if (hasName && name) {
      updates.name = name;
    }
    if (hasParent) {
      updates.parent_id = parentId ?? null;
    }

    const { data, error } = await adminClient
      .from("tags")
      .update(updates)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id, name, parent_id")
      .single();
    if (error) {
      if (error.code === "23505") {
        return jsonError("同一层级下已存在同名标签", 409, "duplicate_tag");
      }
      throw error;
    }

    return NextResponse.json({
      tag: { id: data.id, name: data.name, parentId: data.parent_id },
    });
  } catch {
    return jsonError("更新标签失败，请稍后重试", 500, "tag_update_failed");
  }
}

export async function DELETE(
  request: Request,
  { params }: TagRouteContext,
): Promise<Response> {
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return jsonError("标签标识无效", 400, "invalid_tag");
    }

    const body = await request.json().catch(() => ({}));
    const childPolicy = body?.childPolicy;
    if (childPolicy !== undefined && !isTagDeletePolicy(childPolicy)) {
      return jsonError("子标签处理方式无效", 400, "invalid_child_policy");
    }

    const user = await getCurrentUser();
    if (!user) {
      return jsonError("请先登录后再管理标签", 401, "unauthorized");
    }

    const adminClient = createSupabaseServerClient();
    const { data: allTags, error: allTagsError } = await adminClient
      .from("tags")
      .select("id, name, parent_id")
      .eq("user_id", user.id);
    if (allTagsError) {
      throw allTagsError;
    }

    const tags = (allTags ?? []) as TagRow[];
    const target = tags.find((tag) => tag.id === id);
    if (!target) {
      return jsonError("标签不存在", 404, "tag_not_found");
    }

    const directChildren = tags.filter((tag) => tag.parent_id === id);
    if (directChildren.length > 0 && !childPolicy) {
      return NextResponse.json(
        {
          error: {
            code: "child_policy_required",
            message: "该标签包含子标签，请明确选择如何处理子标签",
          },
          childCount: directChildren.length,
        },
        { status: 409 },
      );
    }

    const descendantIds = collectDescendantTagIds(tags, id);
    if (childPolicy === "move-children") {
      const { error: moveError } = await adminClient
        .from("tags")
        .update({ parent_id: target.parent_id })
        .eq("user_id", user.id)
        .eq("parent_id", id);
      if (moveError) {
        if (moveError.code === "23505") {
          return jsonError(
            "子标签移动后会与上级同名，未删除任何标签",
            409,
            "duplicate_tag",
          );
        }
        throw moveError;
      }
    }

    const idsToDelete =
      childPolicy === "delete-subtree" ? [id, ...descendantIds] : [id];
    const { error: deleteError } = await adminClient
      .from("tags")
      .delete()
      .eq("user_id", user.id)
      .in("id", idsToDelete);
    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({ ok: true, deletedTagIds: idsToDelete });
  } catch {
    return jsonError("删除标签失败，请稍后重试", 500, "tag_delete_failed");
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
