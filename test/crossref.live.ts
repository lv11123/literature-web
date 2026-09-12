import { writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  CrossrefClientError,
  searchCrossref,
} from "../src/lib/server/sources/crossref";

const resultPath = path.join(process.cwd(), "CROSSREF-LIVE-RESULT.md");
const startedAt = new Date().toISOString();

type LiveResult = {
  status: "success" | "failed";
  startedAt: string;
  finishedAt: string;
  keyword: string;
  page: number;
  requestsMade: number;
  doi?: string;
  authors?: string[];
  venue?: string;
  year?: number;
  pdfLinkFound?: boolean;
  openAccessStatus?: string;
  errorStatus?: number;
};

let liveResult: LiveResult = {
  status: "failed",
  startedAt,
  finishedAt: startedAt,
  keyword: "Attention Is All You Need",
  page: 1,
  requestsMade: 1,
};

afterAll(async () => {
  const lines = [
    "# Crossref 真实接口测试结果",
    "",
    `- 测试时间（UTC）：${liveResult.finishedAt}`,
    `- 请求关键词：${liveResult.keyword}`,
    `- 页码：${liveResult.page}`,
    `- 实际请求次数：${liveResult.requestsMade}`,
    `- 结果：${liveResult.status === "success" ? "成功" : "失败"}`,
  ];

  if (liveResult.status === "success") {
    lines.push(`- DOI：${liveResult.doi ?? "未返回"}`);
    lines.push(`- 作者：${liveResult.authors?.join("、") ?? "未返回"}`);
    lines.push(`- 出版物：${liveResult.venue ?? "未返回"}`);
    lines.push(`- 年份：${liveResult.year ?? "未返回"}`);
    lines.push(
      `- Crossref PDF 链接线索：${liveResult.pdfLinkFound ? "有" : "无"}`,
    );
    lines.push(`- 开放获取状态：${liveResult.openAccessStatus ?? "未返回"}`);
  } else if (liveResult.errorStatus !== undefined) {
    lines.push(`- HTTP 状态：${liveResult.errorStatus}`);
  }

  lines.push(
    "- 访问边界：Crossref 链接不直接视为开放 PDF；本次仅验证元数据，未下载或代理全文。",
  );
  lines.push(
    "- Key/邮箱保护：未记录请求 URL、响应原文或服务端联系邮箱。普通 `pnpm test` 不会执行此测试。",
    "",
  );

  await writeFile(resultPath, `${lines.join("\n")}\n`, "utf8");
});

describe("Crossref live interface", () => {
  it("verifies DOI, authors, publication and year with one request", async () => {
    try {
      const result = await searchCrossref({
        keyword: liveResult.keyword,
        year: { from: 2017, to: 2017 },
        page: liveResult.page,
      });
      const paper = result.papers.find(
        (candidate) =>
          candidate.identifier &&
          candidate.authors.length > 0 &&
          candidate.venue &&
          candidate.year === 2017,
      );

      expect(paper).toBeDefined();
      expect(paper?.identifier).toMatch(/^10\./);
      expect(paper?.authors.length).toBeGreaterThan(0);
      expect(paper?.venue).toBeTruthy();
      expect(paper?.year).toBe(2017);

      liveResult = {
        ...liveResult,
        status: "success",
        finishedAt: new Date().toISOString(),
        doi: paper?.identifier ?? undefined,
        authors: paper?.authors,
        venue: paper?.venue ?? undefined,
        year: paper?.year ?? undefined,
        pdfLinkFound: paper?.pdfUrl !== null,
        openAccessStatus: paper?.openAccessStatus,
      };
    } catch (error) {
      liveResult = {
        ...liveResult,
        finishedAt: new Date().toISOString(),
        errorStatus:
          error instanceof CrossrefClientError ? error.status : undefined,
      };
      throw error;
    }
  }, 30_000);
});
