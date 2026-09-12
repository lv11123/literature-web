import { expect, test } from "@playwright/test";

test("home page opens", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
});

test("submits the original keyword and shows an empty state", async ({
  page,
}) => {
  const submittedRequest: { url: URL | null } = { url: null };

  await page.route("**/api/search?**", async (route) => {
    submittedRequest.url = new URL(route.request().url());
    await new Promise((resolve) => setTimeout(resolve, 150));
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [],
        total: 0,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "success", error: null },
          Crossref: { status: "success", error: null },
          arXiv: { status: "success", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  const keyword = " 多模态 Language  ";
  await page.getByLabel("输入关键词").fill(keyword);
  await page.getByRole("button", { name: "搜索文献" }).click();

  await expect(page.getByRole("status")).toHaveText("正在搜索文献...");
  await expect(page.getByText("暂未找到相关文献")).toBeVisible();
  expect(submittedRequest.url?.searchParams.get("keyword")).toBe(keyword);
  expect(submittedRequest.url?.searchParams.get("year")).toBe("last-5-years");
  expect(submittedRequest.url?.searchParams.get("openAccess")).toBe("all");
  expect(submittedRequest.url?.searchParams.getAll("sources")).toEqual([
    "OpenAlex",
    "Crossref",
    "arXiv",
  ]);
});

test("renders a unified result list from the search API response", async ({
  page,
}) => {
  await page.route("**/api/search?**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [
          {
            title: "Open PDF paper",
            authors: ["A. Author"],
            abstract: "An abstract from the search response.",
            year: 2024,
            venue: "Example Journal",
            identifier: "10.1000/open",
            citationCount: 12,
            sources: ["OpenAlex"],
            openAccessStatus: "open",
            pdfUrl: "https://example.test/open.pdf",
            officialUrl: "https://example.test/open",
          },
          {
            title: "Open metadata paper",
            authors: ["B. Author"],
            abstract: null,
            year: 2023,
            venue: "Example Conference",
            identifier: "arXiv:2301.00001",
            citationCount: null,
            sources: ["arXiv"],
            openAccessStatus: "open",
            pdfUrl: null,
            officialUrl: "https://example.test/open-metadata",
          },
          {
            title: "Metadata only paper",
            authors: ["C. Author"],
            abstract: "Metadata-only abstract.",
            year: 2022,
            venue: "Example Journal",
            identifier: "10.1000/closed",
            citationCount: 3,
            sources: ["Crossref"],
            openAccessStatus: "unknown",
            pdfUrl: null,
            officialUrl: "https://example.test/closed",
          },
          {
            title: "Closed paper",
            authors: [],
            abstract: null,
            year: null,
            venue: null,
            identifier: null,
            citationCount: null,
            sources: ["Crossref"],
            openAccessStatus: "closed",
            pdfUrl: null,
            officialUrl: "https://example.test/closed-paper",
          },
        ],
        total: 4,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "success", error: null },
          Crossref: { status: "success", error: null },
          arXiv: { status: "success", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("open access");
  await page.getByRole("button", { name: "搜索文献" }).click();

  const resultItems = page.locator(".lit-result-item");
  await expect(resultItems).toHaveCount(4);
  await expect(resultItems.nth(0)).toContainText("Open PDF paper");
  await expect(resultItems.nth(0)).toContainText("PDF 可用");
  await expect(resultItems.nth(0)).toContainText("开放获取");
  await expect(resultItems.nth(0)).toContainText(
    "An abstract from the search response.",
  );
  await expect(
    resultItems.nth(0).getByRole("link", { name: "下载开放获取 PDF" }),
  ).toHaveCount(0);
  await expect(
    resultItems.nth(0).getByRole("link", { name: "官网查看" }),
  ).toBeVisible();

  await expect(resultItems.nth(1)).toContainText("开放获取");
  await expect(resultItems.nth(1)).not.toContainText("PDF 可用");
  await expect(
    resultItems.nth(1).getByRole("link", { name: "下载开放获取 PDF" }),
  ).toHaveCount(0);

  await expect(resultItems.nth(2)).toContainText("仅元数据");
  await expect(resultItems.nth(2)).not.toContainText("PDF 可用");
  await expect(
    resultItems.nth(2).getByRole("link", { name: "前往官网" }),
  ).toBeVisible();

  await expect(resultItems.nth(3)).toContainText("仅元数据");
  await expect(resultItems.nth(3)).not.toContainText("开放获取");
});

test("shows a direct PDF link only for a confirmed open-access record", async ({
  page,
}) => {
  await page.route("**/api/search?**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [
          {
            title: "Confirmed open paper",
            authors: [],
            abstract: null,
            year: 2024,
            venue: null,
            identifier: "10.1000/confirmed-open",
            citationCount: null,
            sources: ["OpenAlex"],
            openAccessStatus: "open",
            pdfUrl: "https://repository.example/confirmed-open.pdf",
            officialUrl: "https://repository.example/confirmed-open",
          },
          {
            title: "Unconfirmed PDF paper",
            authors: [],
            abstract: null,
            year: 2024,
            venue: null,
            identifier: "10.1000/unconfirmed-pdf",
            citationCount: null,
            sources: ["Crossref"],
            openAccessStatus: "unknown",
            pdfUrl: "https://publisher.example/unconfirmed-pdf.pdf",
            officialUrl: "https://publisher.example/unconfirmed-pdf",
          },
          {
            title: "Closed PDF paper",
            authors: [],
            abstract: null,
            year: 2024,
            venue: null,
            identifier: "10.1000/closed-pdf",
            citationCount: null,
            sources: ["Crossref"],
            openAccessStatus: "closed",
            pdfUrl: "https://publisher.example/closed-pdf.pdf",
            officialUrl: "https://publisher.example/closed-pdf",
          },
          {
            title: "Malicious PDF paper",
            authors: [],
            abstract: null,
            year: 2024,
            venue: null,
            identifier: "10.1000/malicious-pdf",
            citationCount: null,
            sources: ["OpenAlex"],
            openAccessStatus: "open",
            pdfUrl: "https://127.0.0.1/metadata.pdf",
            officialUrl: "https://publisher.example/malicious-pdf",
          },
        ],
        total: 4,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "success", error: null },
          Crossref: { status: "success", error: null },
          arXiv: { status: "idle", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("open pdf");
  await page.getByRole("button", { name: "搜索文献" }).click();

  const resultItems = page.locator(".lit-result-item");
  await expect(resultItems.nth(0)).toContainText("PDF 可用");
  await expect(
    resultItems.nth(0).getByRole("link", { name: "下载开放获取 PDF" }),
  ).toHaveCount(0);
  await expect(resultItems.nth(1)).not.toContainText("PDF 可用");
  await expect(
    resultItems.nth(1).getByRole("link", { name: "下载开放获取 PDF" }),
  ).toHaveCount(0);
  await expect(resultItems.nth(2)).not.toContainText("PDF 可用");
  await expect(
    resultItems.nth(2).getByRole("link", { name: "下载开放获取 PDF" }),
  ).toHaveCount(0);
  await expect(
    resultItems.nth(3).getByRole("link", { name: "下载开放获取 PDF" }),
  ).toHaveCount(0);
});

test("opens only a safe official detail link for restricted records", async ({
  page,
}) => {
  await page.route("**/api/search?**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [
          {
            title: "Restricted official page",
            authors: [],
            abstract: null,
            year: 2024,
            venue: null,
            identifier: "10.1000/restricted",
            citationCount: null,
            sources: ["Crossref"],
            openAccessStatus: "unknown",
            pdfUrl: null,
            officialUrl: "https://publisher.example/article/10.1000/restricted",
          },
          {
            title: "Unsafe official page",
            authors: [],
            abstract: null,
            year: 2024,
            venue: null,
            identifier: "10.1000/unsafe",
            citationCount: null,
            sources: ["Crossref"],
            openAccessStatus: "closed",
            pdfUrl: null,
            officialUrl: "javascript:alert(1)",
          },
        ],
        total: 2,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "idle", error: null },
          Crossref: { status: "success", error: null },
          arXiv: { status: "idle", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("restricted paper");
  await page.getByRole("button", { name: "搜索文献" }).click();

  const resultItems = page.locator(".lit-result-item");
  const officialLink = resultItems.nth(0).getByRole("link", {
    name: "前往官网",
  });
  await expect(officialLink).toHaveAttribute(
    "href",
    "https://publisher.example/article/10.1000/restricted",
  );
  await expect(officialLink).toHaveAttribute("target", "_blank");
  await expect(officialLink).toHaveAttribute("rel", "noreferrer");
  await expect(
    resultItems.nth(1).getByRole("link", { name: "前往官网" }),
  ).toHaveCount(0);
});

test("opens and closes the right-side quick detail without a PDF download button", async ({
  page,
}) => {
  await page.route("**/api/search?**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [
          {
            title: "Quick detail paper",
            authors: ["A. Author", "B. Researcher"],
            abstract: "A complete abstract for quick detail testing.",
            year: 2024,
            venue: "Example Journal",
            identifier: "10.1000/quick-detail",
            citationCount: 42,
            sources: ["OpenAlex", "Crossref"],
            openAccessStatus: "open",
            pdfUrl: "https://example.test/quick-detail.pdf",
            officialUrl: "https://example.test/quick-detail",
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "success", error: null },
          Crossref: { status: "success", error: null },
          arXiv: { status: "idle", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("quick detail");
  await page.getByRole("button", { name: "搜索文献" }).click();
  await page
    .getByRole("button", { name: "查看Quick detail paper的快速详情" })
    .click();

  const detail = page.locator(".lit-quick-detail");
  await expect(detail).toBeVisible();
  await expect(detail).toContainText("Quick detail paper");
  await expect(detail).toContainText("A. Author、B. Researcher");
  await expect(detail).toContainText("2024");
  await expect(detail).toContainText(
    "A complete abstract for quick detail testing.",
  );
  await expect(detail).toContainText("10.1000/quick-detail");
  await expect(detail).toContainText("42");
  await expect(detail).toContainText("OpenAlex、Crossref");
  await expect(detail).toContainText("开放获取");
  await expect(detail).toContainText("已确认开放获取 PDF");
  await expect(
    detail.getByRole("link", { name: "下载开放获取 PDF" }),
  ).toHaveCount(0);
  await expect(detail.getByRole("link", { name: "官网查看" })).toBeVisible();

  await page.screenshot({
    path: "quick-detail-screenshot.png",
    fullPage: true,
  });
  await detail.getByRole("button", { name: "关闭快速详情" }).click();
  await expect(detail).toHaveCount(0);
});

test("opens the independent detail page in the confirmed section order", async ({
  page,
}) => {
  await page.route("**/api/search?**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [
          {
            title: "Independent detail paper",
            authors: ["A. Author"],
            abstract: "The unified abstract stays in the source language.",
            year: 2024,
            venue: "Example Journal",
            identifier: "10.1000/independent-detail",
            citationCount: 27,
            sources: ["OpenAlex", "Crossref"],
            openAccessStatus: "open",
            pdfUrl: "https://example.test/independent-detail.pdf",
            officialUrl: "https://example.test/independent-detail",
            sourceRecords: [
              {
                title: "Independent detail paper",
                authors: ["A. Author"],
                abstract: "The OpenAlex abstract.",
                year: 2024,
                venue: "Example Journal",
                identifier: "10.1000/independent-detail",
                citationCount: 27,
                sources: ["OpenAlex"],
                openAccessStatus: "open",
                pdfUrl: "https://example.test/independent-detail.pdf",
                officialUrl: "https://example.test/independent-detail",
              },
              {
                title: "Independent detail paper",
                authors: ["A. Author"],
                abstract: null,
                year: 2024,
                venue: null,
                identifier: "https://doi.org/10.1000/independent-detail",
                citationCount: 25,
                sources: ["Crossref"],
                openAccessStatus: "unknown",
                pdfUrl: null,
                officialUrl: "https://doi.org/10.1000/independent-detail",
              },
            ],
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "success", error: null },
          Crossref: { status: "success", error: null },
          arXiv: { status: "idle", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("independent detail");
  await page.getByRole("button", { name: "搜索文献" }).click();
  await page.getByRole("link", { name: "查看详情" }).click();

  await expect(page).toHaveURL(/\/papers\/10\.1000%2Findependent-detail/);
  const sections = page.locator(".lit-detail-section > h2");
  await expect(sections).toHaveText([
    "基本信息",
    "摘要",
    "全文获取",
    "各数据源记录",
  ]);

  const detail = page.locator(".lit-detail-page");
  await expect(detail).toContainText("Independent detail paper");
  await expect(detail).toContainText(
    "The unified abstract stays in the source language.",
  );
  await expect(detail).toContainText("27");
  await expect(detail).toContainText("OpenAlex、Crossref");
  await expect(detail).toContainText("The OpenAlex abstract.");
  await expect(detail).toContainText("OpenAlex");
  await expect(detail).toContainText("Crossref");
  await expect(
    page.getByRole("link", { name: "下载开放获取 PDF" }),
  ).toBeVisible();
  await expect(detail).not.toContainText("暂无");

  await page.screenshot({
    path: "paper-detail-screenshot.png",
    fullPage: true,
  });
});

test("downloads a single paper as BibTeX from the detail page", async ({
  page,
}) => {
  const paper = {
    title: "BibTeX export paper",
    authors: ["A. Author"],
    abstract: "The exported abstract.",
    year: 2024,
    venue: "Example Journal",
    identifier: "10.1000/bibtex-export",
    citationCount: 5,
    sources: ["Crossref"],
    openAccessStatus: "unknown",
    pdfUrl: null,
    officialUrl: "https://publisher.example/bibtex-export",
  };
  const record = encodeURIComponent(JSON.stringify(paper));

  await page.goto(
    `/papers/${encodeURIComponent(paper.identifier)}?record=${record}`,
  );

  const exportLink = page.getByRole("link", { name: "导出 BibTeX" });
  await expect(exportLink).toHaveAttribute("download", /\.bib$/);
  await expect(exportLink).toHaveAttribute("href", /^data:text\/plain/);
  const risLink = page.getByRole("link", { name: "导出 RIS" });
  await expect(risLink).toHaveAttribute("download", /\.ris$/);
  await expect(risLink).toHaveAttribute("href", /^data:text\/plain/);
  await expect(page.getByRole("link", { name: /批量/ })).toHaveCount(0);
});

test("shows progressive source states without resetting filters or scroll", async ({
  page,
}) => {
  const paper = {
    title: "Progressive paper",
    authors: ["A. Author"],
    abstract: "A progressively returned result.",
    year: 2024,
    venue: "Example Journal",
    identifier: "10.1000/progressive",
    citationCount: 8,
    sources: ["OpenAlex"],
    openAccessStatus: "open",
    pdfUrl: "https://example.test/progressive.pdf",
    officialUrl: "https://example.test/progressive",
  };
  const initialResponse = {
    papers: [],
    total: 0,
    page: 1,
    pageSize: 20,
    sources: {
      OpenAlex: { status: "loading", error: null },
      Crossref: { status: "loading", error: null },
      arXiv: { status: "loading", error: null },
    },
  };
  const openAlexResponse = {
    papers: [paper],
    total: 1,
    page: 1,
    pageSize: 20,
    sources: {
      OpenAlex: { status: "success", error: null },
      Crossref: { status: "loading", error: null },
      arXiv: { status: "loading", error: null },
    },
  };
  const crossrefResponse = {
    ...openAlexResponse,
    sources: {
      OpenAlex: { status: "success", error: null },
      Crossref: {
        status: "timeout",
        error: { code: "timeout", message: "Crossref 请求超时" },
      },
      arXiv: { status: "loading", error: null },
    },
  };
  const finalResponse = {
    ...crossrefResponse,
    sources: {
      OpenAlex: { status: "success", error: null },
      Crossref: {
        status: "timeout",
        error: { code: "timeout", message: "Crossref 请求超时" },
      },
      arXiv: {
        status: "error",
        error: { code: "unavailable", message: "arXiv 服务不可用" },
      },
    },
  };

  await page.route("**/api/search?**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    await route.fulfill({
      contentType: "application/x-ndjson",
      body: [
        { type: "initial", source: null, response: initialResponse },
        { type: "source", source: "OpenAlex", response: openAlexResponse },
        { type: "source", source: "Crossref", response: crossrefResponse },
        { type: "source", source: "arXiv", response: finalResponse },
      ]
        .map((event) => JSON.stringify(event))
        .join("\n"),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "OpenAlex", exact: true }).click();
  await page.getByRole("button", { name: "更多筛选" }).click();
  await page.getByLabel("输入关键词").fill("progressive search");
  await page.getByRole("button", { name: "搜索文献" }).click();

  await expect(page.locator(".lit-source-status-loading")).toHaveCount(1);
  await expect(page.locator(".lit-source-status-loading")).toContainText(
    "OpenAlex",
  );
  const scrollBeforeCompletion = await page.evaluate(() => {
    window.scrollTo(0, 200);
    return window.scrollY;
  });

  await expect(page.locator(".lit-source-status-success")).toContainText(
    "OpenAlex",
  );
  await expect(page.locator(".lit-source-status-timeout")).toContainText(
    "Crossref",
  );
  await expect(page.locator(".lit-source-status-error")).toContainText("arXiv");
  await expect(page.locator(".lit-result-item")).toContainText(
    "Progressive paper",
  );
  await expect(
    page.getByRole("button", { name: "OpenAlex", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "更多筛选" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBe(scrollBeforeCompletion);
});

test("submits changed year, open access, and source filters", async ({
  page,
}) => {
  const submittedRequest: { url: URL | null } = { url: null };

  await page.route("**/api/search?**", async (route) => {
    submittedRequest.url = new URL(route.request().url());
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [],
        total: 0,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "success", error: null },
          Crossref: { status: "success", error: null },
          arXiv: { status: "success", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("年份筛选").selectOption("all");
  await page.getByRole("button", { name: "开放获取", exact: true }).click();
  await page.getByRole("button", { name: "OpenAlex", exact: true }).click();
  await page.getByLabel("输入关键词").fill("computer vision");
  await page.getByRole("button", { name: "搜索文献" }).click();

  await expect(page.getByRole("status")).toHaveText("暂未找到相关文献");
  expect(submittedRequest.url?.searchParams.get("year")).toBe("all");
  expect(submittedRequest.url?.searchParams.get("openAccess")).toBe(
    "open-only",
  );
  expect(submittedRequest.url?.searchParams.getAll("sources")).toEqual([
    "OpenAlex",
  ]);
});

test("submits the selected sort while preserving the other filters", async ({
  page,
}) => {
  const submittedRequest: { url: URL | null } = { url: null };

  await page.route("**/api/search?**", async (route) => {
    submittedRequest.url = new URL(route.request().url());
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [],
        total: 0,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "success", error: null },
          Crossref: { status: "idle", error: null },
          arXiv: { status: "idle", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("原语言 keyword");
  await page.getByLabel("年份筛选").selectOption("all");
  await page.getByRole("button", { name: "开放获取", exact: true }).click();
  await page.getByRole("button", { name: "OpenAlex", exact: true }).click();
  await page.getByRole("button", { name: "更多筛选" }).click();
  await page.getByLabel("排序方式").selectOption("newest");
  await page.getByRole("button", { name: "搜索文献" }).click();

  await expect(page.getByText("暂未找到相关文献")).toBeVisible();
  expect(submittedRequest.url?.searchParams.get("keyword")).toBe(
    "原语言 keyword",
  );
  expect(submittedRequest.url?.searchParams.get("year")).toBe("all");
  expect(submittedRequest.url?.searchParams.get("openAccess")).toBe(
    "open-only",
  );
  expect(submittedRequest.url?.searchParams.get("sort")).toBe("newest");
  expect(submittedRequest.url?.searchParams.getAll("sources")).toEqual([
    "OpenAlex",
  ]);
});

test("navigates from the first page to the last page with all conditions preserved", async ({
  page,
}) => {
  const submittedRequests: URL[] = [];

  await page.route("**/api/search?**", async (route) => {
    const url = new URL(route.request().url());
    submittedRequests.push(url);
    const requestedPage = Number(url.searchParams.get("page"));
    const isLastPage = requestedPage === 3;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [
          {
            title: isLastPage ? "Last page paper" : "First page paper",
            authors: ["A. Author"],
            abstract: null,
            year: 2025,
            venue: "Example Journal",
            identifier: isLastPage ? "10.1000/last" : "10.1000/first",
            citationCount: 1,
            sources: ["Crossref"],
            openAccessStatus: "unknown",
            pdfUrl: null,
            officialUrl: "https://example.test/paper",
          },
        ],
        total: 41,
        page: requestedPage,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "idle", error: null },
          Crossref: { status: "success", error: null },
          arXiv: { status: "idle", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("分页 keyword");
  await page.getByLabel("年份筛选").selectOption("all");
  await page.getByRole("button", { name: "开放获取", exact: true }).click();
  await page.getByRole("button", { name: "全文搜索", exact: true }).click();
  await page.getByRole("button", { name: "Crossref", exact: true }).click();
  await page.getByRole("button", { name: "更多筛选" }).click();
  await page.getByLabel("排序方式").selectOption("citations");
  await page.getByRole("button", { name: "搜索文献" }).click();

  await expect(page.getByText("第 1 / 3 页")).toBeVisible();
  await expect(page.getByText("First page paper")).toBeVisible();
  await expect(page.getByRole("button", { name: "第一页" })).toBeDisabled();
  await page.getByRole("button", { name: "末页" }).click();

  await expect(page.getByText("第 3 / 3 页")).toBeVisible();
  await expect(page.getByText("Last page paper")).toBeVisible();
  await expect(page.getByRole("button", { name: "末页" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "第一页" })).toBeEnabled();

  const lastRequest = submittedRequests.at(-1)!;
  expect(lastRequest.searchParams.get("keyword")).toBe("分页 keyword");
  expect(lastRequest.searchParams.get("sources")).toBe("Crossref");
  expect(lastRequest.searchParams.get("year")).toBe("all");
  expect(lastRequest.searchParams.get("openAccess")).toBe("open-only");
  expect(lastRequest.searchParams.get("scope")).toBe("fulltext");
  expect(lastRequest.searchParams.get("sort")).toBe("citations");
  expect(lastRequest.searchParams.get("page")).toBe("3");
  expect(lastRequest.searchParams.get("pageSize")).toBe("20");
});

test("shows an empty page while keeping pagination available", async ({
  page,
}) => {
  await page.route("**/api/search?**", async (route) => {
    const url = new URL(route.request().url());
    const requestedPage = Number(url.searchParams.get("page"));
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers:
          requestedPage === 1
            ? [
                {
                  title: "Only first page paper",
                  authors: [],
                  abstract: null,
                  year: 2025,
                  venue: null,
                  identifier: "10.1000/only-first",
                  citationCount: null,
                  sources: ["OpenAlex"],
                  openAccessStatus: "unknown",
                  pdfUrl: null,
                  officialUrl: "https://example.test/only-first",
                },
              ]
            : [],
        total: 41,
        page: requestedPage,
        pageSize: 20,
        sources: {
          OpenAlex: { status: "success", error: null },
          Crossref: { status: "idle", error: null },
          arXiv: { status: "idle", error: null },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("empty page");
  await page.getByRole("button", { name: "搜索文献" }).click();
  await expect(page.getByText("第 1 / 3 页")).toBeVisible();
  await page.getByRole("button", { name: "下一页" }).click();

  await expect(page.getByText("第 2 页暂无相关文献")).toBeVisible();
  await expect(page.getByRole("button", { name: "第一页" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "末页" })).toBeEnabled();
});

test("builds official external search links from the current keyword", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("输入关键词").fill("C++ & AI/ML? #模型");

  const expectedHosts = [
    "kns.cnki.net",
    "s.wanfangdata.com.cn",
    "link.springer.com",
    "ieeexplore.ieee.org",
  ];
  const links = page.locator(".lit-external a");
  await expect(links).toHaveCount(4);

  for (let index = 0; index < expectedHosts.length; index += 1) {
    const href = await links.nth(index).getAttribute("href");
    const url = new URL(href ?? "");
    expect(url.hostname).toBe(expectedHosts[index]);
    expect(Array.from(url.searchParams.values())).toContain(
      "C++ & AI/ML? #模型",
    );
    await expect(links.nth(index)).toHaveAttribute("target", "_blank");
    await expect(links.nth(index)).toHaveAttribute("rel", "noreferrer");
  }
});

test("submits fulltext scope and explains unsupported sources", async ({
  page,
}) => {
  const submittedRequest: { url: URL | null } = { url: null };

  await page.route("**/api/search?**", async (route) => {
    submittedRequest.url = new URL(route.request().url());
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [],
        total: 0,
        page: 1,
        pageSize: 20,
        sources: {
          OpenAlex: {
            status: "error",
            error: {
              code: "unsupported",
              message: "该来源不支持全文查询",
            },
          },
          Crossref: {
            status: "error",
            error: {
              code: "unsupported",
              message: "该来源不支持全文查询",
            },
          },
          arXiv: {
            status: "error",
            error: {
              code: "unsupported",
              message: "该来源不支持全文查询",
            },
          },
        },
      }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "全文搜索", exact: true }).click();
  await expect(page.getByRole("note")).toContainText(
    "仅覆盖依法开放且数据源支持全文查询的内容",
  );
  await page.getByLabel("输入关键词").fill("open access systems");
  await page.getByRole("button", { name: "搜索文献" }).click();

  await expect(page.getByText("暂未找到相关文献")).toBeVisible();
  await expect(page.locator(".lit-search-status-warning")).toContainText(
    "OpenAlex、Crossref、arXiv不支持全文查询",
  );
  expect(submittedRequest.url?.searchParams.get("scope")).toBe("fulltext");
});

test("expands and collapses the confirmed extra filters with the keyboard", async ({
  page,
}) => {
  await page.goto("/");

  const moreFilters = page.getByRole("button", { name: "更多筛选" });
  const panel = page.locator("#lit-more-filters-panel");

  await expect(moreFilters).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toHaveCount(0);

  await moreFilters.press("Enter");
  await expect(moreFilters).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();
  await expect(page.getByLabel("文献类型")).toBeVisible();
  await expect(page.getByLabel("排序方式")).toBeVisible();

  await moreFilters.press("Space");
  await expect(moreFilters).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toHaveCount(0);
});

test("shows the search error returned by the API", async ({ page }) => {
  await page.route("**/api/search?**", async (route) => {
    await route.fulfill({
      status: 502,
      contentType: "application/json",
      body: JSON.stringify({
        error: { message: "搜索服务暂时不可用" },
      }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("computer vision");
  await page.getByRole("button", { name: "搜索文献" }).click();

  await expect(page.locator(".lit-search-status-error")).toHaveText(
    "搜索服务暂时不可用",
  );
});
