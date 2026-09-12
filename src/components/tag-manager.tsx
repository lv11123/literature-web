"use client";

import { useMemo, useState, type FormEvent } from "react";
import type { LibraryTag } from "../types/library";
import type { TagDeletePolicy } from "../lib/library/tag-validation";

type TagManagerProps = {
  tags: LibraryTag[];
  onChanged: () => void;
};

type TagDialogType = "rename" | "move" | "delete";
type TagDialog = { type: TagDialogType; tag: LibraryTag } | null;

export function TagManager({ tags, onChanged }: TagManagerProps) {
  const [newName, setNewName] = useState("");
  const [newParentId, setNewParentId] = useState("");
  const [dialog, setDialog] = useState<TagDialog>(null);
  const [dialogName, setDialogName] = useState("");
  const [dialogParentId, setDialogParentId] = useState("");
  const [deletePolicy, setDeletePolicy] = useState<TagDeletePolicy | "">("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const childrenByParent = useMemo(() => groupTags(tags), [tags]);
  const rootTags = childrenByParent.get(null) ?? [];

  async function createTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const succeeded = await runTagRequest(
      "/api/library/tags",
      {
        method: "POST",
        body: JSON.stringify({
          name: newName,
          parentId: newParentId || null,
        }),
      },
      "标签已创建",
    );
    if (!succeeded) {
      return;
    }
    setNewName("");
    setNewParentId("");
  }

  function openDialog(type: TagDialogType, tag: LibraryTag) {
    setError(null);
    setMessage(null);
    setDialog({ type, tag });
    setDialogName(tag.name);
    setDialogParentId(tag.parentId ?? "");
    setDeletePolicy("");
  }

  async function submitDialog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog) {
      return;
    }

    if (dialog.type === "rename") {
      const succeeded = await runTagRequest(
        `/api/library/tags/${dialog.tag.id}`,
        { method: "PATCH", body: JSON.stringify({ name: dialogName }) },
        "标签已重命名",
      );
      if (succeeded) {
        setDialog(null);
      }
    } else if (dialog.type === "move") {
      const succeeded = await runTagRequest(
        `/api/library/tags/${dialog.tag.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ parentId: dialogParentId || null }),
        },
        "标签已移动",
      );
      if (succeeded) {
        setDialog(null);
      }
    } else {
      const hasChildren =
        (childrenByParent.get(dialog.tag.id) ?? []).length > 0;
      if (hasChildren && !deletePolicy) {
        setError("请先明确选择如何处理子标签");
        return;
      }
      const succeeded = await runTagRequest(
        `/api/library/tags/${dialog.tag.id}`,
        {
          method: "DELETE",
          body: JSON.stringify(
            deletePolicy ? { childPolicy: deletePolicy } : {},
          ),
        },
        "标签已删除，文献未被删除",
      );
      if (succeeded) {
        setDialog(null);
      }
    }
  }

  async function runTagRequest(
    url: string,
    init: { method: string; body: string },
    successMessage: string,
  ): Promise<boolean> {
    if (isBusy) {
      return false;
    }
    setIsBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(url, {
        ...init,
        headers: { "Content-Type": "application/json" },
      });
      const payload = (await response.json()) as unknown;
      if (!response.ok) {
        throw new Error(getMessage(payload, "标签操作失败，请稍后重试"));
      }
      setMessage(successMessage);
      onChanged();
      return true;
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "标签操作失败，请稍后重试",
      );
      return false;
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="lit-tag-manager">
      <form
        className="lit-tag-create"
        aria-label="创建标签"
        onSubmit={createTag}
      >
        <label>
          <span>新标签</span>
          <input
            aria-label="新标签名称"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="输入标签名称"
            maxLength={100}
            required
          />
        </label>
        <label>
          <span>父标签</span>
          <select
            aria-label="新标签父级"
            value={newParentId}
            onChange={(event) => setNewParentId(event.target.value)}
          >
            <option value="">顶级标签</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={isBusy}>
          创建标签
        </button>
      </form>

      {message ? (
        <p className="lit-tag-message" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="lit-tag-message lit-tag-message-error" role="alert">
          {error}
        </p>
      ) : null}

      {rootTags.length > 0 ? (
        <ul className="lit-library-tags">
          {rootTags.map((tag) => (
            <TagTreeItem
              childrenByParent={childrenByParent}
              key={tag.id}
              onOpen={openDialog}
              tag={tag}
            />
          ))}
        </ul>
      ) : (
        <p className="lit-library-muted">暂无标签</p>
      )}

      {dialog ? (
        <section
          className="lit-tag-dialog"
          aria-label={`${dialog.type === "rename" ? "重命名" : dialog.type === "move" ? "移动" : "删除"}标签`}
        >
          <div className="lit-tag-dialog-heading">
            <strong>
              {dialog.type === "rename"
                ? "重命名标签"
                : dialog.type === "move"
                  ? "移动标签"
                  : "删除标签"}
            </strong>
            <button type="button" onClick={() => setDialog(null)}>
              取消
            </button>
          </div>

          <form onSubmit={submitDialog}>
            {dialog.type === "rename" ? (
              <label>
                <span>标签名称</span>
                <input
                  aria-label="重命名后的标签名称"
                  value={dialogName}
                  onChange={(event) => setDialogName(event.target.value)}
                  maxLength={100}
                  required
                />
              </label>
            ) : null}

            {dialog.type === "move" ? (
              <label>
                <span>移动到</span>
                <select
                  aria-label="移动到父标签"
                  value={dialogParentId}
                  onChange={(event) => setDialogParentId(event.target.value)}
                >
                  <option value="">顶级标签</option>
                  {getMoveTargets(tags, dialog.tag.id).map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      {tag.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {dialog.type === "delete" ? (
              <DeleteOptions
                childTags={childrenByParent.get(dialog.tag.id) ?? []}
                policy={deletePolicy}
                onChange={setDeletePolicy}
              />
            ) : null}

            <button
              type="submit"
              disabled={
                isBusy ||
                (dialog.type === "delete" &&
                  (childrenByParent.get(dialog.tag.id) ?? []).length > 0 &&
                  !deletePolicy)
              }
            >
              {dialog.type === "delete" ? "确认删除标签" : "保存"}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  );
}

function TagTreeItem({
  tag,
  childrenByParent,
  onOpen,
}: {
  tag: LibraryTag;
  childrenByParent: Map<string | null, LibraryTag[]>;
  onOpen: (type: TagDialogType, tag: LibraryTag) => void;
}) {
  const children = childrenByParent.get(tag.id) ?? [];
  return (
    <li>
      <div className="lit-library-tag-row">
        <span className="lit-library-tag">{tag.name}</span>
        <div className="lit-tag-actions">
          <button
            type="button"
            onClick={() => onOpen("rename", tag)}
            aria-label={`重命名 ${tag.name}`}
          >
            重命名
          </button>
          <button
            type="button"
            onClick={() => onOpen("move", tag)}
            aria-label={`移动 ${tag.name}`}
          >
            移动
          </button>
          <button
            type="button"
            onClick={() => onOpen("delete", tag)}
            aria-label={`删除 ${tag.name}`}
          >
            删除
          </button>
        </div>
      </div>
      {children.length > 0 ? (
        <ul>
          {children.map((child) => (
            <TagTreeItem
              childrenByParent={childrenByParent}
              key={child.id}
              onOpen={onOpen}
              tag={child}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function DeleteOptions({
  childTags,
  policy,
  onChange,
}: {
  childTags: LibraryTag[];
  policy: TagDeletePolicy | "";
  onChange: (policy: TagDeletePolicy | "") => void;
}) {
  return (
    <div className="lit-tag-delete-options">
      <p>删除标签不会删除文献，只会移除标签关系。</p>
      {childTags.length > 0 ? (
        <fieldset>
          <legend>该标签有子标签，请明确处理方式</legend>
          <label>
            <input
              type="radio"
              name="child-policy"
              value="move-children"
              checked={policy === "move-children"}
              onChange={() => onChange("move-children")}
            />
            将子标签移到当前标签的上级
          </label>
          <label>
            <input
              type="radio"
              name="child-policy"
              value="delete-subtree"
              checked={policy === "delete-subtree"}
              onChange={() => onChange("delete-subtree")}
            />
            删除当前标签及全部子标签
          </label>
        </fieldset>
      ) : (
        <p>确认删除“当前标签”吗？</p>
      )}
    </div>
  );
}

function groupTags(tags: LibraryTag[]): Map<string | null, LibraryTag[]> {
  const groups = new Map<string | null, LibraryTag[]>();
  for (const tag of tags) {
    const children = groups.get(tag.parentId) ?? [];
    children.push(tag);
    groups.set(tag.parentId, children);
  }
  return groups;
}

function getMoveTargets(tags: LibraryTag[], tagId: string): LibraryTag[] {
  const blocked = new Set([tagId, ...getDescendantIds(tags, tagId)]);
  return tags.filter((tag) => !blocked.has(tag.id));
}

function getDescendantIds(tags: LibraryTag[], rootId: string): string[] {
  const descendants: string[] = [];
  const pending = [rootId];
  while (pending.length > 0) {
    const parentId = pending.shift();
    if (!parentId) {
      continue;
    }
    for (const tag of tags) {
      if (tag.parentId === parentId) {
        descendants.push(tag.id);
        pending.push(tag.id);
      }
    }
  }
  return descendants;
}

function getMessage(value: unknown, fallback: string): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "message" in value.error &&
    typeof value.error.message === "string"
  ) {
    return value.error.message;
  }
  return fallback;
}
