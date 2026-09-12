"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  createBibtexCollection,
  getBibtexCollectionFilename,
} from "../lib/export/bibtex";
import {
  createRisCollection,
  getRisCollectionFilename,
} from "../lib/export/ris";
import type {
  LibraryItem,
  LibraryReadingStatus,
  LibraryResponse,
  LibraryTag,
  LibraryStatusFilter,
} from "../types/library";
import { TagManager } from "./tag-manager";

const STATUS_LABELS: Record<LibraryStatusFilter, string> = {
  all: "全部状态",
  unread: "未读",
  reading: "阅读中",
  read: "已读",
};

const READING_STATUS_OPTIONS: LibraryReadingStatus[] = [
  "unread",
  "reading",
  "read",
];

type LibraryWorkspaceProps = {
  email: string | null;
};

export function LibraryWorkspace({ email }: LibraryWorkspaceProps) {
  const router = useRouter();
  const [accountEmail, setAccountEmail] = useState<string | null>(email);
  const [searchInput, setSearchInput] = useState("");
  const [searchKeyword, setSearchKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<LibraryStatusFilter>("all");
  const [tagFilter, setTagFilter] = useState("");
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tagRefreshKey, setTagRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((payload: unknown) => {
        if (!active) {
          return;
        }
        if (!isAuthenticatedPayload(payload)) {
          router.replace("/login");
          return;
        }
        setAccountEmail(getSessionEmail(payload) ?? email);
        setIsCheckingSession(false);
      })
      .catch(() => {
        if (active) {
          router.replace("/login");
        }
      });

    return () => {
      active = false;
    };
  }, [email, router]);

  useEffect(() => {
    if (isCheckingSession) {
      return;
    }

    let active = true;
    async function loadLibrary() {
      try {
        const params = new URLSearchParams({ readingStatus: statusFilter });
        if (searchKeyword.trim()) {
          params.set("keyword", searchKeyword);
        }
        if (tagFilter) {
          params.set("tagId", tagFilter);
        }
        const response = await fetch(`/api/library?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as unknown;
        if (!response.ok) {
          throw new Error(getMessage(payload, "读取文献库失败，请稍后重试"));
        }
        if (!isLibraryResponse(payload)) {
          throw new Error("读取文献库失败，请稍后重试");
        }
        if (!active) {
          return;
        }
        setData(payload);
        setSelectedItemId((current) =>
          payload.items.some((item) => item.id === current)
            ? current
            : (payload.items[0]?.id ?? null),
        );
        setIsLoading(false);
      } catch (requestError) {
        if (!active) {
          return;
        }
        setError(
          requestError instanceof Error
            ? requestError.message
            : "读取文献库失败，请稍后重试",
        );
        setIsLoading(false);
      }
    }

    void loadLibrary();

    return () => {
      active = false;
    };
  }, [
    isCheckingSession,
    searchKeyword,
    statusFilter,
    tagFilter,
    tagRefreshKey,
  ]);

  const selectedItem =
    data?.items.find((item) => item.id === selectedItemId) ?? null;
  const visibleItemIds = data?.items.map((item) => item.id) ?? [];
  const selectedItems =
    data?.items.filter((item) => selectedItemIds.includes(item.id)) ?? [];
  const areAllVisibleItemsSelected =
    visibleItemIds.length > 0 &&
    visibleItemIds.every((itemId) => selectedItemIds.includes(itemId));

  function toggleItemSelection(itemId: string) {
    setSelectedItemIds((current) =>
      current.includes(itemId)
        ? current.filter((selectedId) => selectedId !== itemId)
        : [...current, itemId],
    );
  }

  function toggleAllVisibleItems() {
    if (areAllVisibleItemsSelected) {
      setSelectedItemIds((current) =>
        current.filter((itemId) => !visibleItemIds.includes(itemId)),
      );
      return;
    }

    setSelectedItemIds((current) =>
      Array.from(new Set([...current, ...visibleItemIds])),
    );
  }

  function downloadSelectedBibtex() {
    if (selectedItems.length === 0) {
      return;
    }

    const blob = new Blob(
      [createBibtexCollection(selectedItems.map((item) => item.paper))],
      { type: "text/plain;charset=utf-8" },
    );
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = getBibtexCollectionFilename();
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 0);
  }

  function downloadSelectedRis() {
    if (selectedItems.length === 0) {
      return;
    }

    const blob = new Blob(
      [createRisCollection(selectedItems.map((item) => item.paper))],
      { type: "text/plain;charset=utf-8" },
    );
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = getRisCollectionFilename();
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 0);
  }

  if (isCheckingSession) {
    return (
      <p className="lit-library-status" role="status">
        正在检查登录状态...
      </p>
    );
  }

  return (
    <>
      <header className="lit-library-heading">
        <div>
          <p className="lit-auth-eyebrow">个人文献库</p>
          <h1 id="library-title">我的文献库</h1>
          <p>
            {accountEmail ? `当前账号：${accountEmail}` : "已登录账号"}
            {data ? ` · ${data.items.length} 篇文献` : ""}
          </p>
        </div>
        <div className="lit-library-filters">
          <label className="lit-library-status-filter">
            <span>阅读状态</span>
            <select
              aria-label="阅读状态筛选"
              value={statusFilter}
              onChange={(event) => {
                setIsLoading(true);
                setError(null);
                setSelectedItemIds([]);
                setStatusFilter(event.target.value as LibraryStatusFilter);
              }}
            >
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="lit-library-status-filter">
            <span>标签筛选</span>
            <select
              aria-label="标签筛选"
              value={tagFilter}
              onChange={(event) => {
                setIsLoading(true);
                setError(null);
                setSelectedItemIds([]);
                setTagFilter(event.target.value);
              }}
            >
              <option value="">全部标签</option>
              {(data?.tags ?? []).map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {formatTagLabel(tag, data?.tags ?? [])}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <form
        className="lit-library-search"
        onSubmit={(event) => {
          event.preventDefault();
          setIsLoading(true);
          setError(null);
          setSelectedItemIds([]);
          setSearchKeyword(searchInput);
        }}
      >
        <label>
          <span>搜索文献库</span>
          <input
            aria-label="搜索文献库关键词"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="搜索标题、作者或个人笔记"
          />
        </label>
        <button type="submit">搜索</button>
      </form>

      {error ? (
        <p className="lit-library-status lit-library-status-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="lit-library-layout">
        <aside className="lit-library-sidebar" aria-label="层级标签">
          <div className="lit-library-section-heading">
            <h2>标签</h2>
            <span>{data?.tags.length ?? 0}</span>
          </div>
          <TagManager
            tags={data?.tags ?? []}
            onChanged={() => {
              setIsLoading(true);
              setTagFilter("");
              setTagRefreshKey((current) => current + 1);
            }}
          />
        </aside>

        <section
          className="lit-library-list"
          aria-labelledby="library-list-title"
        >
          <div className="lit-library-section-heading">
            <h2 id="library-list-title">已收藏文献</h2>
            {isLoading ? <span>正在加载...</span> : null}
          </div>
          <div className="lit-library-selection-toolbar">
            <label>
              <input
                type="checkbox"
                aria-label="选择当前列表全部文献"
                checked={areAllVisibleItemsSelected}
                onChange={toggleAllVisibleItems}
                disabled={visibleItemIds.length === 0}
              />
              <span>全选当前列表</span>
            </label>
            <span>{selectedItems.length} 篇已选择</span>
            <button
              type="button"
              onClick={downloadSelectedBibtex}
              disabled={selectedItems.length === 0}
            >
              导出选中文献 BibTeX
            </button>
            <button
              type="button"
              onClick={downloadSelectedRis}
              disabled={selectedItems.length === 0}
            >
              导出选中文献 RIS
            </button>
          </div>
          {data && data.items.length > 0 ? (
            <ul>
              {data.items.map((item) => (
                <LibraryItemCard
                  item={item}
                  tags={data.tags}
                  isSelected={item.id === selectedItemId}
                  isItemSelected={selectedItemIds.includes(item.id)}
                  key={item.id}
                  onSelect={() => setSelectedItemId(item.id)}
                  onToggleSelected={() => toggleItemSelection(item.id)}
                  onTagsChanged={() => {
                    setIsLoading(true);
                    setTagRefreshKey((current) => current + 1);
                  }}
                />
              ))}
            </ul>
          ) : isLoading ? (
            <p className="lit-library-empty" role="status">
              正在加载文献...
            </p>
          ) : (
            <p className="lit-library-empty" role="status">
              当前筛选下暂无已收藏文献。
            </p>
          )}
        </section>

        <aside className="lit-library-notes" aria-label="个人笔记">
          <div className="lit-library-section-heading">
            <h2>个人笔记</h2>
            <span>只读</span>
          </div>
          {selectedItem ? (
            <>
              <h3>{selectedItem.paper.title}</h3>
              <MarkdownNoteEditor
                key={selectedItem.id}
                initialContent={selectedItem.note?.content ?? ""}
                itemId={selectedItem.id}
              />
            </>
          ) : (
            <p className="lit-library-muted">选择一篇文献查看个人笔记。</p>
          )}
        </aside>
      </div>
    </>
  );
}

type NoteSaveState = "saved" | "pending" | "saving" | "error";

function MarkdownNoteEditor({
  itemId,
  initialContent,
}: {
  itemId: string;
  initialContent: string;
}) {
  const [content, setContent] = useState(initialContent);
  const [saveState, setSaveState] = useState<NoteSaveState>("saved");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentRef = useRef(initialContent);
  const requestIdRef = useRef(0);
  const AUTOSAVE_DELAY = 700;

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function saveNote(nextContent: string) {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setSaveState("saving");

    try {
      const response = await fetch(
        `/api/library/items/${encodeURIComponent(itemId)}/note`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: nextContent }),
        },
      );
      const payload = (await response.json()) as unknown;
      if (!response.ok) {
        throw new Error(
          getMessage(payload, "保存 Markdown 笔记失败，请稍后重试"),
        );
      }
      if (requestId === requestIdRef.current) {
        setSaveState("saved");
      }
    } catch {
      if (requestId === requestIdRef.current) {
        setSaveState("error");
      }
    }
  }

  function scheduleSave(nextContent: string) {
    contentRef.current = nextContent;
    setContent(nextContent);
    setSaveState("pending");
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void saveNote(nextContent);
    }, AUTOSAVE_DELAY);
  }

  function flushSave() {
    if (!timerRef.current) {
      return;
    }
    clearTimeout(timerRef.current);
    timerRef.current = null;
    void saveNote(contentRef.current);
  }

  return (
    <>
      <textarea
        aria-label="Markdown笔记编辑器"
        className="lit-library-note-editor"
        value={content}
        onBlur={flushSave}
        onChange={(event) => scheduleSave(event.target.value)}
        placeholder="记录这篇文献的个人笔记..."
      />
      <small className="lit-library-note-save-status" role="status">
        {saveState === "pending"
          ? "等待自动保存..."
          : saveState === "saving"
            ? "正在保存..."
            : saveState === "error"
              ? "自动保存失败，请重试"
              : "已自动保存"}
      </small>
    </>
  );
}

function LibraryItemCard({
  item,
  tags,
  isSelected,
  isItemSelected,
  onSelect,
  onToggleSelected,
  onTagsChanged,
}: {
  item: LibraryItem;
  tags: LibraryTag[];
  isSelected: boolean;
  isItemSelected: boolean;
  onSelect: () => void;
  onToggleSelected: () => void;
  onTagsChanged: () => void;
}) {
  const assignedTags = item.tags
    .map((tagId) => tags.find((tag) => tag.id === tagId))
    .filter((tag): tag is LibraryTag => Boolean(tag));

  return (
    <li>
      <div className="lit-library-item-row">
        <label className="lit-library-item-select">
          <input
            type="checkbox"
            aria-label={`选择 ${item.paper.title}`}
            checked={isItemSelected}
            onChange={onToggleSelected}
          />
          <span className="sr-only">选择</span>
        </label>
        <button
          className={`lit-library-item ${isSelected ? "lit-library-item-selected" : ""}`}
          type="button"
          onClick={onSelect}
          aria-pressed={isSelected}
        >
          <span className="lit-library-item-status">
            {STATUS_LABELS[item.readingStatus]}
          </span>
          <span className="lit-library-item-content">
            <strong>{item.paper.title}</strong>
            <span>
              {item.paper.authors.length > 0
                ? item.paper.authors.join("、")
                : "暂无作者信息"}
            </span>
            <span className="lit-library-item-meta">
              {item.paper.year ?? "年份未知"}
              {item.paper.venue ? ` · ${item.paper.venue}` : ""}
              {item.paper.sources.length > 0
                ? ` · ${item.paper.sources.join("、")}`
                : ""}
            </span>
          </span>
        </button>
      </div>
      <ItemTagEditor
        item={item}
        assignedTags={assignedTags}
        allTags={tags}
        onChanged={onTagsChanged}
      />
      <ReadingStatusEditor item={item} onChanged={onTagsChanged} />
    </li>
  );
}

function ReadingStatusEditor({
  item,
  onChanged,
}: {
  item: LibraryItem;
  onChanged: () => void;
}) {
  const [selectedStatus, setSelectedStatus] = useState<LibraryReadingStatus>(
    item.readingStatus,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function updateStatus(nextStatus: LibraryReadingStatus) {
    if (nextStatus === item.readingStatus || isBusy) {
      return;
    }

    setSelectedStatus(nextStatus);
    setIsBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/library/items/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ readingStatus: nextStatus }),
        },
      );
      const payload = (await response.json()) as unknown;
      if (!response.ok) {
        throw new Error(getMessage(payload, "修改阅读状态失败，请稍后重试"));
      }
      setMessage(`已更新为${STATUS_LABELS[nextStatus]}`);
      onChanged();
    } catch (requestError) {
      setSelectedStatus(item.readingStatus);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "修改阅读状态失败，请稍后重试",
      );
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="lit-library-item-status-editor">
      <label>
        <span>阅读状态</span>
        <select
          aria-label={`修改 ${item.paper.title} 的阅读状态`}
          value={selectedStatus}
          onChange={(event) =>
            void updateStatus(event.target.value as LibraryReadingStatus)
          }
          disabled={isBusy}
        >
          {READING_STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      {message ? (
        <span className="lit-library-item-status-message" role="status">
          {message}
        </span>
      ) : null}
      {error ? (
        <span
          className="lit-library-item-status-message lit-library-item-status-message-error"
          role="alert"
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

function ItemTagEditor({
  item,
  assignedTags,
  allTags,
  onChanged,
}: {
  item: LibraryItem;
  assignedTags: LibraryTag[];
  allTags: LibraryTag[];
  onChanged: () => void;
}) {
  const [selectedTagId, setSelectedTagId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const availableTags = allTags.filter((tag) => !item.tags.includes(tag.id));

  async function addTag() {
    if (!selectedTagId || isBusy) {
      return;
    }
    await runRequest(
      `/api/library/items/${encodeURIComponent(item.id)}/tags`,
      { method: "POST", body: JSON.stringify({ tagId: selectedTagId }) },
      "标签已添加",
    );
  }

  async function removeTag(tag: LibraryTag) {
    if (isBusy) {
      return;
    }
    await runRequest(
      `/api/library/items/${encodeURIComponent(item.id)}/tags/${encodeURIComponent(tag.id)}`,
      { method: "DELETE" },
      `已移除标签“${tag.name}”`,
    );
  }

  async function runRequest(
    url: string,
    init: RequestInit,
    successMessage: string,
  ) {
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
        throw new Error(getMessage(payload, "文献标签操作失败，请稍后重试"));
      }
      setMessage(successMessage);
      setSelectedTagId("");
      onChanged();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "文献标签操作失败，请稍后重试",
      );
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="lit-library-item-tags">
      <div className="lit-library-item-tag-list" aria-label="已添加标签">
        <span className="lit-library-item-tags-label">标签</span>
        {assignedTags.length > 0 ? (
          assignedTags.map((tag) => (
            <span className="lit-library-item-tag" key={tag.id}>
              {formatTagLabel(tag, allTags)}
              <button
                type="button"
                aria-label={`移除标签 ${tag.name}`}
                onClick={() => void removeTag(tag)}
                disabled={isBusy}
              >
                移除
              </button>
            </span>
          ))
        ) : (
          <span className="lit-library-muted">未添加</span>
        )}
      </div>
      {availableTags.length > 0 ? (
        <div className="lit-library-item-tag-add">
          <label>
            <span>添加标签</span>
            <select
              aria-label={`为 ${item.paper.title} 添加标签`}
              value={selectedTagId}
              onChange={(event) => setSelectedTagId(event.target.value)}
              disabled={isBusy}
            >
              <option value="">选择标签</option>
              {availableTags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {formatTagLabel(tag, allTags)}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void addTag()}
            disabled={!selectedTagId || isBusy}
          >
            添加
          </button>
        </div>
      ) : null}
      {message ? (
        <span className="lit-library-item-tag-message" role="status">
          {message}
        </span>
      ) : null}
      {error ? (
        <span
          className="lit-library-item-tag-message lit-library-item-tag-message-error"
          role="alert"
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

function isAuthenticatedPayload(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "authenticated" in value &&
    value.authenticated === true
  );
}

function getSessionEmail(value: unknown): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "email" in value &&
    typeof value.email === "string"
  ) {
    return value.email;
  }
  return null;
}

function isLibraryResponse(value: unknown): value is LibraryResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    "items" in value &&
    Array.isArray(value.items) &&
    "tags" in value &&
    Array.isArray(value.tags)
  );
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

function formatTagLabel(tag: LibraryTag, tags: LibraryTag[]): string {
  const byId = new Map(tags.map((item) => [item.id, item]));
  const names = [tag.name];
  const visited = new Set([tag.id]);
  let parentId = tag.parentId;

  while (parentId && !visited.has(parentId)) {
    visited.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) {
      break;
    }
    names.unshift(parent.name);
    parentId = parent.parentId;
  }

  return names.join(" / ");
}
