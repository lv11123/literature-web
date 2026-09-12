import { writeFile } from "node:fs/promises";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  OpenAlexClientError,
  searchOpenAlex,
} from "../src/lib/server/sources/openalex";

const resultPath = path.join(process.cwd(), "OPENALEX-LIVE-RESULT.md");
const startedAt = new Date().toISOString();

type LiveResult = {
  status: "success" | "failed";
  startedAt: string;
  finishedAt: string;
  keyword: string;
  page: number;
  requestsMade: number;
  total?: number;
  returned?: number;
  errorStatus?: number;
};

let liveResult: LiveResult = {
  status: "failed",
  startedAt,
  finishedAt: startedAt,
  keyword: "computer science",
  page: 1,
  requestsMade: 1,
};

afterAll(async () => {
  const lines = [
    "# OpenAlex 真实接口测试结果",
    "",
    `- 测试时间（UTC）：${liveResult.finishedAt}`,
    `- 请求关键词：${liveResult.keyword}`,
    `- 页码：${liveResult.page}`,
    `- 实际请求次数：${liveResult.requestsMade}`,
    `- 结果：${liveResult.status === "success" ? "成功" : "失败"}`,
  ];

  if (liveResult.status === "success") {
    lines.push(`- OpenAlex 总结果数：${liveResult.total ?? 0}`);
    lines.push(`- 本次返回记录数：${liveResult.returned ?? 0}`);
  } else if (liveResult.errorStatus !== undefined) {
    lines.push(`- HTTP 状态：${liveResult.errorStatus}`);
  }

  lines.push(
    "- Key 保护：测试未输出请求 URL、响应原文或 API Key；如配置 Key，仅由客户端从服务端环境变量读取。",
  );
  lines.push(
    "- 备注：本文件由手动真实接口测试命令更新。普通 `pnpm test` 不会执行此测试。",
    "",
  );

  await writeFile(resultPath, `${lines.join("\n")}\n`, "utf8");
});

describe("OpenAlex live interface", () => {
  it("performs one minimal page-one request", async () => {
    try {
      const result = await searchOpenAlex({
        keyword: liveResult.keyword,
        page: liveResult.page,
        openAccessOnly: false,
      });

      liveResult = {
        ...liveResult,
        status: "success",
        finishedAt: new Date().toISOString(),
        total: result.total,
        returned: result.papers.length,
      };

      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
      expect(result.papers.length).toBeLessThanOrEqual(20);
    } catch (error) {
      liveResult = {
        ...liveResult,
        finishedAt: new Date().toISOString(),
        errorStatus:
          error instanceof OpenAlexClientError ? error.status : undefined,
      };
      throw error;
    }
  }, 30_000);
});
