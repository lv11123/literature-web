"use client";

import Link from "next/link";
import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  OpenAccessFilter,
  SearchResponse,
  SearchSort,
  SearchSourceState,
  SearchSourceStatus,
  SearchScope,
  SearchSource,
  YearFilter,
} from "../types/search";
import type { SearchResultPaper } from "../types/paper";
import type { SavedSearch } from "../types/saved-search";
import { getSafeOfficialDetailUrl } from "../lib/papers/official-link";
import { getSafePdfUrl } from "../lib/papers/open-access";
import {
  buildExternalSearchUrl,
  EXTERNAL_SEARCH_SOURCES,
} from "../lib/external-search";
import { buildPaperDetailHref } from "../lib/paper-detail";
import { AuthRequiredAction } from "../components/auth-required-action";
import { AddToLibraryAction } from "../components/add-to-library-action";

const SEARCH_SOURCES: SearchSource[] = ["OpenAlex", "Crossref", "arXiv"];
const SEARCH_PAGE_SIZE = 20;

const SOURCE_STATUS_LABELS: Record<SearchSourceStatus, string> = {
  idle: "未选择",
  loading: "加载中",
  queued: "排队中",
  success: "成功",
  timeout: "超时",
  error: "失败",
};

function createInitialSearchResponse(
  source: SearchSource | "all",
  scope: SearchScope,
  page: number,
): SearchResponse {
  const selectedSources = new Set(source === "all" ? SEARCH_SOURCES : [source]);
  const sources = Object.fromEntries(
    SEARCH_SOURCES.map((searchSource) => {
      const selected = selectedSources.has(searchSource);
      const unsupported = selected && scope === "fulltext";
      const state: SearchSourceState = {
        status: unsupported ? "error" : selected ? "loading" : "idle",
        error: unsupported
          ? { code: "unsupported", message: "该来源不支持全文查询" }
          : null,
      };
      return [searchSource, state];
    }),
  ) as Record<SearchSource, SearchSourceState>;

  return {
    papers: [],
    total: 0,
    page,
    pageSize: SEARCH_PAGE_SIZE,
    sources,
  };
}

type ProgressiveSearchEvent = {
  type: "initial" | "cached" | "source";
  source: SearchSource | null;
  response: SearchResponse;
};

function isProgressiveSearchEvent(
  value: unknown,
): value is ProgressiveSearchEvent {
  return (
    typeof value === "object" &&
    value !== null &&
    "response" in value &&
    typeof value.response === "object" &&
    value.response !== null &&
    "papers" in value.response &&
    "sources" in value.response
  );
}

function getSearchErrorMessage(value: unknown): string {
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
  return "搜索失败，请稍后重试";
}

async function consumeSearchResponse(
  response: Response,
  controller: AbortController,
  onEvent: (response: SearchResponse) => void,
): Promise<void> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    throw new Error(getSearchErrorMessage(await response.json()));
  }

  if (!contentType.includes("application/x-ndjson") || !response.body) {
    const payload = (await response.json()) as SearchResponse;
    if (!controller.signal.aborted) {
      onEvent(payload);
    }
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const chunk = await reader.read();
      buffer += decoder.decode(chunk.value ?? new Uint8Array(), {
        stream: !chunk.done,
      });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.trim()) {
          continue;
        }
        const payload: unknown = JSON.parse(line);
        if (isProgressiveSearchEvent(payload)) {
          if (!controller.signal.aborted) {
            onEvent(payload.response);
          }
        } else {
          throw new Error(getSearchErrorMessage(payload));
        }
      }

      if (chunk.done) {
        break;
      }
    }

    const finalLine = buffer.trim();
    if (finalLine) {
      const payload: unknown = JSON.parse(finalLine);
      if (isProgressiveSearchEvent(payload)) {
        if (!controller.signal.aborted) {
          onEvent(payload.response);
        }
      } else {
        throw new Error(getSearchErrorMessage(payload));
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function hasPdf(paper: SearchResultPaper): boolean {
  return (
    paper.openAccessStatus === "open" && getSafePdfUrl(paper.pdfUrl) !== null
  );
}

function hasOpenAccess(paper: SearchResultPaper): boolean {
  return paper.openAccessStatus === "open";
}

function isMetadataOnly(paper: SearchResultPaper): boolean {
  return !hasPdf(paper) && !hasOpenAccess(paper);
}

function getOpenAccessLabel(paper: SearchResultPaper): string {
  if (paper.openAccessStatus === "open") {
    return "开放获取";
  }
  if (paper.openAccessStatus === "closed") {
    return "非开放获取";
  }
  return "未确认";
}

function getFullTextAccessLabel(paper: SearchResultPaper): string {
  if (hasPdf(paper) && hasOpenAccess(paper)) {
    return "已确认开放获取 PDF";
  }
  if (getSafeOfficialDetailUrl(paper)) {
    return "前往官网查看";
  }
  return "仅元数据，暂无已确认全文地址";
}

function isSamePaper(
  left: SearchResultPaper | null,
  right: SearchResultPaper,
): boolean {
  return left?.identifier === right.identifier && left?.title === right.title;
}

function isSavedSearchResponse(
  value: unknown,
): value is { savedSearches: SavedSearch[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "savedSearches" in value &&
    Array.isArray(value.savedSearches)
  );
}

function isSavedSearchPayload(
  value: unknown,
): value is { savedSearch: SavedSearch } {
  return (
    typeof value === "object" &&
    value !== null &&
    "savedSearch" in value &&
    isSavedSearch(value.savedSearch)
  );
}

function isSavedSearch(value: unknown): value is SavedSearch {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "keyword" in value &&
    typeof value.keyword === "string" &&
    "scope" in value &&
    (value.scope === "metadata" || value.scope === "fulltext") &&
    "sources" in value &&
    Array.isArray(value.sources) &&
    "year" in value &&
    (value.year === "last-5-years" || value.year === "all") &&
    "openAccess" in value &&
    (value.openAccess === "all" || value.openAccess === "open-only") &&
    "sort" in value &&
    (value.sort === "relevance" ||
      value.sort === "newest" ||
      value.sort === "citations") &&
    "createdAt" in value &&
    typeof value.createdAt === "string" &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string"
  );
}

function formatSavedSearchDetails(savedSearch: SavedSearch): string {
  const scope = savedSearch.scope === "fulltext" ? "全文" : "元数据";
  const year = savedSearch.year === "last-5-years" ? "近五年" : "全部年份";
  const openAccess =
    savedSearch.openAccess === "open-only" ? "开放获取" : "全部获取状态";
  const sort =
    savedSearch.sort === "newest"
      ? "最新发表"
      : savedSearch.sort === "citations"
        ? "引用量"
        : "综合排序";
  return `${scope} · ${savedSearch.sources.join("、")} · ${year} · ${openAccess} · ${sort}`;
}

export default function Home() {
  const [keyword, setKeyword] = useState("");
  const [year, setYear] = useState<YearFilter>("last-5-years");
  const [openAccess, setOpenAccess] = useState<OpenAccessFilter>("all");
  const [scope, setScope] = useState<SearchScope>("metadata");
  const [source, setSource] = useState<SearchSource | "all">("all");
  const [sort, setSort] = useState<SearchSort>("relevance");
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false);
  const [searchResponse, setSearchResponse] = useState<SearchResponse | null>(
    null,
  );
  const [selectedPaper, setSelectedPaper] = useState<SearchResultPaper | null>(
    null,
  );
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
  const [savedSearchesLoaded, setSavedSearchesLoaded] = useState(false);
  const [savedSearchMessage, setSavedSearchMessage] = useState<string | null>(
    null,
  );
  const [savedSearchError, setSavedSearchError] = useState<string | null>(null);
  const [savedSearchBusyId, setSavedSearchBusyId] = useState<string | null>(
    null,
  );
  const [isSavedSearchMenuOpen, setIsSavedSearchMenuOpen] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pendingScrollYRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (pendingScrollYRef.current === null) {
      return;
    }

    window.scrollTo({ top: pendingScrollYRef.current, behavior: "auto" });
    pendingScrollYRef.current = null;
  }, [searchResponse]);

  useEffect(() => {
    return () => abortControllerRef.current?.abort();
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/saved-searches", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          return null;
        }
        const payload: unknown = await response.json();
        return isSavedSearchResponse(payload) ? payload : null;
      })
      .then((payload) => {
        if (!active || !payload) {
          return;
        }
        setSavedSearches(payload.savedSearches);
        setSavedSearchesLoaded(true);
      })
      .catch(() => {
        // Anonymous visitors do not need a saved-search request to succeed.
      });

    return () => {
      active = false;
    };
  }, []);

  async function searchPage(requestedPage: number) {
    abortControllerRef.current?.abort();

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const params = new URLSearchParams({
      keyword,
      scope,
      year,
      openAccess,
      sort,
      page: String(requestedPage),
      pageSize: String(SEARCH_PAGE_SIZE),
    });
    const requestedSources = source === "all" ? SEARCH_SOURCES : [source];
    requestedSources.forEach((requestedSource) => {
      params.append("sources", requestedSource);
    });

    setIsSearching(true);
    setSearchError(null);
    setSelectedPaper(null);
    updateSearchResponse(
      createInitialSearchResponse(source, scope, requestedPage),
    );

    try {
      const response = await fetch(`/api/search?${params.toString()}`, {
        headers: { Accept: "application/x-ndjson, application/json" },
        signal: controller.signal,
      });
      await consumeSearchResponse(response, controller, updateSearchResponse);
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }

      if (abortControllerRef.current === controller) {
        setSearchError(
          error instanceof Error ? error.message : "搜索失败，请稍后重试",
        );
      }
    } finally {
      if (abortControllerRef.current === controller) {
        setIsSearching(false);
      }
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await searchPage(1);
  }

  async function saveCurrentSearch() {
    setSavedSearchMessage(null);
    setSavedSearchError(null);
    const response = await fetch("/api/saved-searches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        keyword,
        scope,
        sources: source === "all" ? SEARCH_SOURCES : [source],
        year,
        openAccess,
        sort,
      }),
    });
    const payload: unknown = await response.json();
    if (!response.ok || !isSavedSearchPayload(payload)) {
      setSavedSearchError(
        getSearchErrorMessage(payload) || "保存检索失败，请稍后重试",
      );
      return;
    }

    setSavedSearches((current) => [payload.savedSearch, ...current]);
    setSavedSearchesLoaded(true);
    setSavedSearchMessage("检索条件已保存");
  }

  async function deleteSavedSearch(savedSearch: SavedSearch) {
    if (savedSearchBusyId) {
      return;
    }

    setSavedSearchBusyId(savedSearch.id);
    setSavedSearchMessage(null);
    setSavedSearchError(null);
    try {
      const response = await fetch(
        `/api/saved-searches/${encodeURIComponent(savedSearch.id)}`,
        { method: "DELETE" },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getSearchErrorMessage(payload));
      }
      setSavedSearches((current) =>
        current.filter((item) => item.id !== savedSearch.id),
      );
      setSavedSearchMessage("已删除保存的检索条件");
    } catch (error) {
      setSavedSearchError(
        error instanceof Error ? error.message : "删除检索失败，请稍后重试",
      );
    } finally {
      setSavedSearchBusyId(null);
    }
  }

  function updateSearchResponse(response: SearchResponse) {
    pendingScrollYRef.current = window.scrollY;
    setSearchResponse(response);
  }

  return (
    <div className="lit-page">
      <div className="lit-shell">
        <header className="lit-topbar">
          <div className="lit-brand">
            <div className="lit-logo" aria-hidden="true">
              <span>文</span>
            </div>
            <strong>文献台</strong>
          </div>

          <nav className="lit-nav" aria-label="一级导航">
            <button
              className="lit-nav-item lit-nav-item-active"
              type="button"
              aria-current="page"
            >
              <span className="lit-nav-icon" aria-hidden="true">
                ⌕
              </span>
              <span>发现文献</span>
            </button>
            <Link className="lit-nav-item" href="/library">
              <span className="lit-nav-icon" aria-hidden="true">
                ▤
              </span>
              <span>我的文献库</span>
            </Link>
          </nav>

          <div className="lit-top-actions">
            <div className="lit-saved-wrap">
              <button
                className="lit-saved"
                type="button"
                aria-expanded={isSavedSearchMenuOpen}
                aria-controls="saved-searches-menu"
                onClick={() => setIsSavedSearchMenuOpen((current) => !current)}
              >
                <span>保存的检索</span>
                <span aria-hidden="true">⌄</span>
              </button>
              {isSavedSearchMenuOpen ? (
                <div className="lit-saved-menu" id="saved-searches-menu">
                  {savedSearchesLoaded ? (
                    savedSearches.length > 0 ? (
                      savedSearches.map((savedSearch) => (
                        <div
                          className="lit-saved-menu-item"
                          key={savedSearch.id}
                        >
                          <div>
                            <strong>{savedSearch.keyword}</strong>
                            <small>
                              {formatSavedSearchDetails(savedSearch)}
                            </small>
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteSavedSearch(savedSearch)}
                            disabled={savedSearchBusyId !== null}
                          >
                            删除
                          </button>
                        </div>
                      ))
                    ) : (
                      <p>暂无已保存检索。</p>
                    )
                  ) : (
                    <p>登录后查看已保存检索。</p>
                  )}
                </div>
              ) : null}
            </div>
            <Link className="lit-login" href="/login">
              登录
            </Link>
          </div>
        </header>

        <main className="lit-main" aria-label="主内容区域">
          <section className="lit-discover" aria-labelledby="discover-title">
            <div className="lit-intro">
              <h1 id="discover-title">
                找到相关论文，确认合法全文，再整理进自己的研究库
              </h1>
              <p>
                聚合 OpenAlex、Crossref 与
                arXiv；其他数据库提供清晰的官网搜索入口。
              </p>
            </div>

            <form className="lit-search-row" onSubmit={handleSearch}>
              <label className="lit-search-field">
                <span className="sr-only">输入关键词</span>
                <span className="lit-search-icon" aria-hidden="true">
                  ⌕
                </span>
                <input
                  aria-label="输入关键词"
                  type="search"
                  placeholder="输入关键词，例如：多模态大语言模型"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                />
              </label>
              <button className="lit-primary" type="submit">
                搜索文献
              </button>
            </form>

            {savedSearchMessage ? (
              <p className="lit-search-status" role="status">
                {savedSearchMessage}
              </p>
            ) : null}
            {savedSearchError ? (
              <p
                className="lit-search-status lit-search-status-error"
                role="alert"
              >
                {savedSearchError}
              </p>
            ) : null}

            <div className="lit-filterbar" aria-label="文献筛选">
              <div className="lit-source-tabs" aria-label="文献来源">
                <button
                  className={`lit-source-tab ${source === "all" ? "lit-source-tab-active" : ""}`}
                  type="button"
                  aria-pressed={source === "all"}
                  onClick={() => setSource("all")}
                >
                  全部来源
                </button>
                <button
                  className={`lit-source-tab ${source === "OpenAlex" ? "lit-source-tab-active" : ""}`}
                  type="button"
                  aria-pressed={source === "OpenAlex"}
                  onClick={() => setSource("OpenAlex")}
                >
                  OpenAlex
                </button>
                <button
                  className={`lit-source-tab ${source === "Crossref" ? "lit-source-tab-active" : ""}`}
                  type="button"
                  aria-pressed={source === "Crossref"}
                  onClick={() => setSource("Crossref")}
                >
                  Crossref
                </button>
                <button
                  className={`lit-source-tab ${source === "arXiv" ? "lit-source-tab-active" : ""}`}
                  type="button"
                  aria-pressed={source === "arXiv"}
                  onClick={() => setSource("arXiv")}
                >
                  arXiv
                </button>
              </div>

              <label className="lit-filter-select">
                <span className="sr-only">年份筛选</span>
                <select
                  aria-label="年份筛选"
                  value={year}
                  onChange={(event) =>
                    setYear(event.target.value as YearFilter)
                  }
                >
                  <option value="last-5-years">近五年</option>
                  <option value="all">全部年份</option>
                </select>
              </label>
              <button
                className={`lit-filter ${openAccess === "open-only" ? "lit-filter-active" : ""}`}
                type="button"
                aria-pressed={openAccess === "open-only"}
                onClick={() =>
                  setOpenAccess((current) =>
                    current === "all" ? "open-only" : "all",
                  )
                }
              >
                开放获取
              </button>
              <button
                className={`lit-filter ${scope === "fulltext" ? "lit-filter-active" : ""}`}
                type="button"
                aria-pressed={scope === "fulltext"}
                onClick={() =>
                  setScope((current) =>
                    current === "metadata" ? "fulltext" : "metadata",
                  )
                }
              >
                全文搜索
              </button>
              <button
                className={`lit-filter ${isMoreFiltersOpen ? "lit-filter-active" : ""}`}
                type="button"
                aria-expanded={isMoreFiltersOpen}
                aria-controls="lit-more-filters-panel"
                onClick={() => setIsMoreFiltersOpen((current) => !current)}
              >
                更多筛选
              </button>
              <AuthRequiredAction
                className="lit-secondary-action"
                label="保存检索"
                onAuthenticated={() => void saveCurrentSearch()}
              />
            </div>

            {isMoreFiltersOpen ? (
              <section
                className="lit-more-panel"
                id="lit-more-filters-panel"
                aria-label="更多筛选"
              >
                <label>
                  <span>文献类型</span>
                  <select aria-label="文献类型" defaultValue="all">
                    <option value="all">全部类型</option>
                    <option value="journal">期刊论文</option>
                    <option value="conference">会议论文</option>
                    <option value="preprint">预印本</option>
                  </select>
                </label>
                <label>
                  <span>排序方式</span>
                  <select
                    aria-label="排序方式"
                    value={sort}
                    onChange={(event) =>
                      setSort(event.target.value as SearchSort)
                    }
                  >
                    <option value="relevance">综合排序</option>
                    <option value="newest">最新发表</option>
                    <option value="citations">引用量</option>
                  </select>
                </label>
              </section>
            ) : null}

            <section className="lit-external" aria-label="其他数据库官网入口">
              <strong>前往其他数据库搜索</strong>
              {EXTERNAL_SEARCH_SOURCES.map(({ id, label }) => (
                <a
                  key={id}
                  href={buildExternalSearchUrl(id, keyword)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {label}
                </a>
              ))}
              <small>
                以上来源暂不支持站内聚合，将携带当前关键词跳转至官方网站。
              </small>
            </section>

            {isSearching ? (
              <p className="lit-search-status" role="status" aria-live="polite">
                正在搜索文献...
              </p>
            ) : null}

            {searchError ? (
              <p
                className="lit-search-status lit-search-status-error"
                role="alert"
              >
                {searchError}
              </p>
            ) : null}

            {!isSearching &&
            !searchError &&
            searchResponse?.papers.length === 0 ? (
              <p className="lit-search-status" role="status" aria-live="polite">
                {searchResponse.total > 0
                  ? `第 ${searchResponse.page} 页暂无相关文献`
                  : "暂未找到相关文献"}
              </p>
            ) : null}

            {searchResponse ? (
              <section className="lit-source-statuses" aria-label="数据源状态">
                {SEARCH_SOURCES.map((searchSource) => {
                  const state = searchResponse.sources[searchSource];
                  return (
                    <div
                      className={`lit-source-status lit-source-status-${state.status}`}
                      key={searchSource}
                    >
                      <span className="lit-source-status-name">
                        {searchSource}
                      </span>
                      <span className="lit-source-status-label">
                        {SOURCE_STATUS_LABELS[state.status]}
                      </span>
                      {state.error ? (
                        <span className="lit-source-status-detail">
                          {state.error.message}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </section>
            ) : null}

            {!searchError && searchResponse?.papers.length ? (
              <section
                className={`lit-results ${selectedPaper ? "lit-results-with-detail" : ""}`}
                aria-label="搜索结果"
              >
                <div className="lit-results-main">
                  <div className="lit-result-header">
                    <strong>搜索结果</strong>
                    <span>{searchResponse.total} 篇</span>
                  </div>
                  <ul className="lit-result-list">
                    {searchResponse.papers.map((paper) => (
                      <li
                        className={`lit-result-item ${isSamePaper(selectedPaper, paper) ? "lit-result-item-selected" : ""}`}
                        key={`${paper.identifier ?? "paper"}-${paper.title}`}
                      >
                        <div
                          className="lit-result-hit-area"
                          role="button"
                          tabIndex={0}
                          aria-pressed={isSamePaper(selectedPaper, paper)}
                          aria-label={`查看${paper.title}的快速详情`}
                          onClick={() => setSelectedPaper(paper)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedPaper(paper);
                            }
                          }}
                        >
                          <div className="lit-result-heading">
                            <h2>{paper.title}</h2>
                            <div
                              className="lit-result-badges"
                              aria-label="文献获取状态"
                            >
                              {hasPdf(paper) ? (
                                <span className="lit-badge lit-badge-pdf">
                                  PDF 可用
                                </span>
                              ) : null}
                              {hasOpenAccess(paper) ? (
                                <span className="lit-badge lit-badge-open">
                                  开放获取
                                </span>
                              ) : null}
                              {isMetadataOnly(paper) ? (
                                <span className="lit-badge lit-badge-neutral">
                                  仅元数据
                                </span>
                              ) : null}
                            </div>
                          </div>
                          {paper.authors.length > 0 ? (
                            <p className="lit-result-authors">
                              {paper.authors.join("、")}
                            </p>
                          ) : null}
                          {paper.abstract ? (
                            <p className="lit-result-abstract">
                              {paper.abstract}
                            </p>
                          ) : null}
                          <dl className="lit-result-meta">
                            {paper.year ? (
                              <div>
                                <dt>年份</dt>
                                <dd>{paper.year}</dd>
                              </div>
                            ) : null}
                            {paper.venue ? (
                              <div>
                                <dt>期刊或会议</dt>
                                <dd>{paper.venue}</dd>
                              </div>
                            ) : null}
                            {paper.identifier ? (
                              <div>
                                <dt>标识符</dt>
                                <dd>{paper.identifier}</dd>
                              </div>
                            ) : null}
                            {paper.citationCount !== null ? (
                              <div>
                                <dt>引用量</dt>
                                <dd>{paper.citationCount}</dd>
                              </div>
                            ) : null}
                            <div>
                              <dt>数据来源</dt>
                              <dd>{paper.sources.join("、")}</dd>
                            </div>
                          </dl>
                        </div>
                        <div className="lit-result-actions">
                          <a
                            className="lit-result-link"
                            href={buildPaperDetailHref(paper)}
                          >
                            查看详情
                          </a>
                          {getSafeOfficialDetailUrl(paper) ? (
                            <a
                              className="lit-result-link"
                              href={
                                getSafeOfficialDetailUrl(paper) ?? undefined
                              }
                              target="_blank"
                              rel="noreferrer"
                            >
                              {paper.openAccessStatus === "open"
                                ? "官网查看"
                                : "前往官网"}
                            </a>
                          ) : null}
                          <AddToLibraryAction paper={paper} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                {selectedPaper ? (
                  <aside
                    className="lit-quick-detail"
                    aria-label="快速详情"
                    aria-labelledby="lit-quick-detail-title"
                  >
                    <div className="lit-quick-detail-header">
                      <strong>快速详情</strong>
                      <button
                        type="button"
                        aria-label="关闭快速详情"
                        onClick={() => setSelectedPaper(null)}
                      >
                        关闭
                      </button>
                    </div>
                    <h2 id="lit-quick-detail-title">{selectedPaper.title}</h2>
                    <dl className="lit-quick-detail-meta">
                      <div>
                        <dt>作者</dt>
                        <dd>
                          {selectedPaper.authors.length > 0
                            ? selectedPaper.authors.join("、")
                            : "暂无作者信息"}
                        </dd>
                      </div>
                      <div>
                        <dt>年份</dt>
                        <dd>{selectedPaper.year ?? "暂无"}</dd>
                      </div>
                      <div>
                        <dt>DOI / 其他标识符</dt>
                        <dd>{selectedPaper.identifier ?? "暂无"}</dd>
                      </div>
                      <div>
                        <dt>引用量</dt>
                        <dd>{selectedPaper.citationCount ?? "暂无引用数据"}</dd>
                      </div>
                      <div>
                        <dt>合并来源</dt>
                        <dd>{selectedPaper.sources.join("、")}</dd>
                      </div>
                      <div>
                        <dt>开放获取状态</dt>
                        <dd>{getOpenAccessLabel(selectedPaper)}</dd>
                      </div>
                      <div>
                        <dt>全文获取方式</dt>
                        <dd>{getFullTextAccessLabel(selectedPaper)}</dd>
                      </div>
                    </dl>
                    <section className="lit-quick-detail-abstract">
                      <h3>摘要</h3>
                      <p>{selectedPaper.abstract ?? "暂无摘要"}</p>
                    </section>
                    {getSafeOfficialDetailUrl(selectedPaper) ? (
                      <a
                        className="lit-result-link"
                        href={
                          getSafeOfficialDetailUrl(selectedPaper) ?? undefined
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        {selectedPaper.openAccessStatus === "open"
                          ? "官网查看"
                          : "前往官网"}
                      </a>
                    ) : null}
                  </aside>
                ) : null}
              </section>
            ) : null}

            {searchResponse &&
            Math.ceil(searchResponse.total / searchResponse.pageSize) > 1 ? (
              <nav className="lit-pagination" aria-label="搜索结果分页">
                <button
                  type="button"
                  onClick={() => void searchPage(1)}
                  disabled={isSearching || searchResponse.page === 1}
                >
                  第一页
                </button>
                <button
                  type="button"
                  onClick={() => void searchPage(searchResponse.page - 1)}
                  disabled={isSearching || searchResponse.page === 1}
                >
                  上一页
                </button>
                <span aria-live="polite">
                  第 {searchResponse.page} /{" "}
                  {Math.ceil(searchResponse.total / searchResponse.pageSize)} 页
                </span>
                <button
                  type="button"
                  onClick={() => void searchPage(searchResponse.page + 1)}
                  disabled={
                    isSearching ||
                    searchResponse.page ===
                      Math.ceil(searchResponse.total / searchResponse.pageSize)
                  }
                >
                  下一页
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void searchPage(
                      Math.ceil(searchResponse.total / searchResponse.pageSize),
                    )
                  }
                  disabled={
                    isSearching ||
                    searchResponse.page ===
                      Math.ceil(searchResponse.total / searchResponse.pageSize)
                  }
                >
                  末页
                </button>
              </nav>
            ) : null}

            {scope === "fulltext" ? (
              <p className="lit-fulltext-notice" role="note">
                全文搜索仅覆盖依法开放且数据源支持全文查询的内容；不支持全文查询的来源不会被标记为全文搜索成功。
              </p>
            ) : null}

            {scope === "fulltext" && searchResponse
              ? (() => {
                  const unsupportedSources = SEARCH_SOURCES.filter(
                    (searchSource) =>
                      searchResponse.sources[searchSource].error?.code ===
                      "unsupported",
                  );
                  return unsupportedSources.length > 0 ? (
                    <p
                      className="lit-search-status lit-search-status-warning"
                      role="status"
                      aria-live="polite"
                    >
                      {unsupportedSources.join("、")}
                      不支持全文查询，未纳入本次全文搜索。
                    </p>
                  ) : null;
                })()
              : null}
          </section>
        </main>
      </div>
    </div>
  );
}
