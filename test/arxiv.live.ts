import { writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { ArxivFetch } from "../src/lib/server/sources/arxiv";
import {
  ArxivClientError,
  parseArxivFeed,
  searchArxiv,
} from "../src/lib/server/sources/arxiv";

const resultPath = path.join(process.cwd(), "ARXIV-LIVE-RESULT.md");
const startedAt = new Date().toISOString();

type LiveResult = {
  status: "success" | "failed";
  startedAt: string;
  finishedAt: string;
  keyword: string;
  yearFrom: number;
  yearTo: number;
  page: number;
  requestsMade: number;
  title?: string;
  abstractPresent?: boolean;
  authorCount?: number;
  publishedDate?: string;
  identifier?: string;
  pdfHost?: string;
  errorStatus?: number;
};

let liveResult: LiveResult = {
  status: "failed",
  startedAt,
  finishedAt: startedAt,
  keyword: "attention",
  yearFrom: 2017,
  yearTo: 2017,
  page: 1,
  requestsMade: 1,
};

afterAll(async () => {
  const lines = [
    "# arXiv 真实接口测试结果",
    "",
    `- 测试时间（UTC）：${liveResult.finishedAt}`,
    `- 请求关键词：${liveResult.keyword}`,
    `- 年份范围：${liveResult.yearFrom}-${liveResult.yearTo}`,
    `- 页码：${liveResult.page}`,
    `- 实际请求次数：${liveResult.requestsMade}`,
    `- 结果：${liveResult.status === "success" ? "成功" : "失败"}`,
  ];

  if (liveResult.status === "success") {
    lines.push(`- 标题：${liveResult.title ?? "未返回"}`);
    lines.push(`- 摘要：${liveResult.abstractPresent ? "有" : "无"}`);
    lines.push(`- 作者数量：${liveResult.authorCount ?? 0}`);
    lines.push(`- 发布日期：${liveResult.publishedDate ?? "未返回"}`);
    lines.push(`- 标识符：${liveResult.identifier ?? "未返回"}`);
    lines.push(`- 公开 PDF 地址主机：${liveResult.pdfHost ?? "未返回"}`);
  } else if (liveResult.errorStatus !== undefined) {
    lines.push(`- HTTP 状态：${liveResult.errorStatus}`);
  }

  lines.push(
    "- 访问边界：仅读取 arXiv 元数据；未下载、保存或代理 PDF。普通 `pnpm test` 不会执行此测试。",
    "",
  );

  await writeFile(resultPath, `${lines.join("\n")}\n`, "utf8");
});

describe("arXiv live interface", () => {
  it("verifies one real result and its public PDF address", async () => {
    let rawXml = "";
    const captureFetch: ArxivFetch = async (input, init) => {
      const response = await fetch(input, init);
      rawXml = await response.text();
      return {
        ok: response.ok,
        status: response.status,
        text: async () => rawXml,
      };
    };

    try {
      const result = await searchArxiv(
        {
          keyword: liveResult.keyword,
          year: { from: liveResult.yearFrom, to: liveResult.yearTo },
          page: liveResult.page,
        },
        captureFetch,
      );
      const paper = result.papers[0];
      const feed = parseArxivFeed(rawXml);
      const entry = feed.entries[0];
      const publishedDate = readText(entry?.published);

      expect(paper).toBeDefined();
      expect(paper?.title).toBeTruthy();
      expect(paper?.abstract).toBeTruthy();
      expect(paper?.authors.length).toBeGreaterThan(0);
      expect(publishedDate).toMatch(/^2017-\d{2}-\d{2}T/);
      expect(paper?.year).toBe(2017);
      expect(paper?.identifier).toMatch(/^arXiv:/);
      expect(paper?.pdfUrl).toMatch(
        /^https?:\/\/(?:export\.)?arxiv\.org\/pdf\//,
      );
      expect(paper?.openAccessStatus).toBe("open");

      const pdfHost = paper?.pdfUrl ? new URL(paper.pdfUrl).host : undefined;
      liveResult = {
        ...liveResult,
        status: "success",
        finishedAt: new Date().toISOString(),
        title: paper?.title,
        abstractPresent: Boolean(paper?.abstract),
        authorCount: paper?.authors.length,
        publishedDate,
        identifier: paper?.identifier ?? undefined,
        pdfHost,
      };
    } catch (error) {
      liveResult = {
        ...liveResult,
        finishedAt: new Date().toISOString(),
        errorStatus:
          error instanceof ArxivClientError ? error.status : undefined,
      };
      throw error;
    }
  }, 30_000);
});

function readText(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim().length > 0) {
    return value;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { "#text"?: unknown })["#text"] === "string"
  ) {
    return (value as { "#text": string })["#text"];
  }
  return undefined;
}
