import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import type { PaperRecord, SearchResultPaper } from "../../../types/paper";
import { parsePaperDetailRecord } from "../../../lib/paper-detail";
import {
  buildBibtexDownloadHref,
  getBibtexFilename,
} from "../../../lib/export/bibtex";
import { buildRisDownloadHref, getRisFilename } from "../../../lib/export/ris";
import { getSafeOfficialDetailUrl } from "../../../lib/papers/official-link";
import { getSafePdfUrl } from "../../../lib/papers/open-access";
import { AddToLibraryAction } from "../../../components/add-to-library-action";

type PaperDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ record?: string }>;
};

export const metadata: Metadata = {
  title: "文献详情 | 文献台",
};

export default async function PaperDetailPage({
  searchParams,
}: PaperDetailPageProps) {
  const { record } = await searchParams;
  const paper = parsePaperDetailRecord(record);

  if (!paper) {
    notFound();
  }

  return <PaperDetailView paper={paper} />;
}

function PaperDetailView({ paper }: { paper: SearchResultPaper }) {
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
            <Link className="lit-nav-item lit-nav-item-active" href="/">
              <span className="lit-nav-icon" aria-hidden="true">
                ⌕
              </span>
              <span>发现文献</span>
            </Link>
            <Link className="lit-nav-item" href="/library">
              <span className="lit-nav-icon" aria-hidden="true">
                ▤
              </span>
              <span>我的文献库</span>
            </Link>
          </nav>
          <div className="lit-top-actions">
            <Link className="lit-login" href="/login">
              登录
            </Link>
          </div>
        </header>

        <main className="lit-detail-main">
          <div className="lit-detail-layout">
            <article className="lit-detail-page" aria-labelledby="paper-title">
              <Link className="lit-detail-back" href="/">
                返回发现文献
              </Link>

              {hasText(paper.title) ? (
                <h1 id="paper-title" className="sr-only">
                  {paper.title}
                </h1>
              ) : null}

              <section
                className="lit-detail-section"
                aria-labelledby="basic-info"
              >
                <h2 id="basic-info">基本信息</h2>
                {hasText(paper.title) ? (
                  <p className="lit-detail-title" aria-hidden="true">
                    {paper.title}
                  </p>
                ) : null}
                <dl className="lit-detail-meta">
                  {paper.authors.length > 0 ? (
                    <DetailField label="作者">
                      {paper.authors.join("、")}
                    </DetailField>
                  ) : null}
                  {paper.year !== null ? (
                    <DetailField label="发表年份">{paper.year}</DetailField>
                  ) : null}
                  {hasText(paper.venue) ? (
                    <DetailField label="期刊或会议">{paper.venue}</DetailField>
                  ) : null}
                  {hasText(paper.identifier) ? (
                    <DetailField label="DOI / 其他标识符">
                      {paper.identifier}
                    </DetailField>
                  ) : null}
                  {paper.citationCount !== null ? (
                    <DetailField label="引用量">
                      {paper.citationCount}
                    </DetailField>
                  ) : null}
                  {paper.sources.length > 0 ? (
                    <DetailField label="合并来源">
                      {paper.sources.join("、")}
                    </DetailField>
                  ) : null}
                </dl>
                <div className="lit-detail-actions">
                  <AddToLibraryAction paper={paper} />
                  <div className="lit-detail-export-links">
                    <a
                      className="lit-detail-link"
                      href={buildBibtexDownloadHref(paper)}
                      download={getBibtexFilename(paper)}
                    >
                      导出 BibTeX
                    </a>
                    <a
                      className="lit-detail-link"
                      href={buildRisDownloadHref(paper)}
                      download={getRisFilename(paper)}
                    >
                      导出 RIS
                    </a>
                  </div>
                </div>
              </section>

              <section
                className="lit-detail-section"
                aria-labelledby="abstract"
              >
                <h2 id="abstract">摘要</h2>
                {hasText(paper.abstract) ? <p>{paper.abstract}</p> : null}
              </section>

              <section
                className="lit-detail-section"
                aria-labelledby="fulltext-access"
              >
                <h2 id="fulltext-access">全文获取</h2>
                <dl className="lit-detail-meta">
                  <DetailField label="开放获取状态">
                    {getOpenAccessLabel(paper)}
                  </DetailField>
                  {paper.openAccessStatus === "open" &&
                  getSafePdfUrl(paper.pdfUrl) ? (
                    <DetailField label="PDF 地址">
                      <a
                        className="lit-detail-link"
                        href={getSafePdfUrl(paper.pdfUrl) ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                      >
                        下载开放获取 PDF
                      </a>
                    </DetailField>
                  ) : null}
                  {getSafeOfficialDetailUrl(paper) ? (
                    <DetailField label="官网地址">
                      <a
                        className="lit-detail-link"
                        href={getSafeOfficialDetailUrl(paper) ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                      >
                        前往官网查看
                      </a>
                    </DetailField>
                  ) : null}
                </dl>
              </section>

              <section
                className="lit-detail-section"
                aria-labelledby="source-records"
              >
                <h2 id="source-records">各数据源记录</h2>
                {paper.sourceRecords?.map((record, index) => (
                  <SourceRecordView
                    key={`${record.sources.join("-")}-${record.identifier ?? index}`}
                    record={record}
                  />
                ))}
              </section>
            </article>
            <aside className="lit-detail-note-panel" aria-label="个人笔记">
              <h2>个人笔记</h2>
              <p>登录后可保存并跨设备同步</p>
              <textarea
                aria-label="Markdown 个人笔记"
                readOnly
                placeholder="登录后在文献库中编辑个人笔记。"
              />
              <div className="lit-detail-note-status">
                <span>Markdown · 可被文献库搜索</span>
                <span>只读</span>
              </div>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}

function DetailField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function SourceRecordView({ record }: { record: PaperRecord }) {
  return (
    <article className="lit-source-record">
      {record.sources.length > 0 ? <h3>{record.sources.join("、")}</h3> : null}
      <dl className="lit-detail-meta">
        {hasText(record.title) ? (
          <DetailField label="标题">{record.title}</DetailField>
        ) : null}
        {record.authors.length > 0 ? (
          <DetailField label="作者">{record.authors.join("、")}</DetailField>
        ) : null}
        {record.abstract !== null ? (
          <DetailField label="摘要">{record.abstract}</DetailField>
        ) : null}
        {record.year !== null ? (
          <DetailField label="发表年份">{record.year}</DetailField>
        ) : null}
        {hasText(record.venue) ? (
          <DetailField label="期刊或会议">{record.venue}</DetailField>
        ) : null}
        {hasText(record.identifier) ? (
          <DetailField label="DOI / 其他标识符">
            {record.identifier}
          </DetailField>
        ) : null}
        {record.citationCount !== null ? (
          <DetailField label="引用量">{record.citationCount}</DetailField>
        ) : null}
        <DetailField label="开放获取状态">
          {getOpenAccessLabel(record)}
        </DetailField>
        {record.openAccessStatus === "open" && getSafePdfUrl(record.pdfUrl) ? (
          <DetailField label="PDF 地址">
            <a
              className="lit-detail-link"
              href={getSafePdfUrl(record.pdfUrl) ?? undefined}
              target="_blank"
              rel="noreferrer"
            >
              查看 PDF 地址
            </a>
          </DetailField>
        ) : null}
        {getSafeOfficialDetailUrl(record) ? (
          <DetailField label="官网地址">
            <a
              className="lit-detail-link"
              href={getSafeOfficialDetailUrl(record) ?? undefined}
              target="_blank"
              rel="noreferrer"
            >
              查看官网地址
            </a>
          </DetailField>
        ) : null}
      </dl>
    </article>
  );
}

function getOpenAccessLabel(paper: PaperRecord): string {
  if (paper.openAccessStatus === "open") {
    return "开放获取";
  }
  if (paper.openAccessStatus === "closed") {
    return "非开放获取";
  }
  return "未确认";
}

function hasText(value: string | null): value is string {
  return value !== null && value.trim().length > 0;
}
