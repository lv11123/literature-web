import { expect, test } from "@playwright/test";

const items = [
  {
    id: "library-item-1",
    readingStatus: "unread",
    createdAt: "2026-09-12T08:00:00.000Z",
    updatedAt: "2026-09-12T08:00:00.000Z",
    paper: {
      title: "机器学习系统",
      authors: ["张三"],
      abstract: null,
      year: 2026,
      venue: "Example Journal",
      identifier: "10.1000/chinese-paper",
      citationCount: 1,
      sources: ["OpenAlex"],
      openAccessStatus: "unknown",
      pdfUrl: null,
      officialUrl: "https://example.test/chinese-paper",
    },
    tags: [],
    note: { content: "保留实验记录", updatedAt: "2026-09-12T08:00:00.000Z" },
  },
  {
    id: "library-item-2",
    readingStatus: "reading",
    createdAt: "2026-09-12T08:00:00.000Z",
    updatedAt: "2026-09-12T08:00:00.000Z",
    paper: {
      title: "Graph Search Methods",
      authors: ["Alice Smith"],
      abstract: null,
      year: 2025,
      venue: "Example Conference",
      identifier: "10.1000/english-paper",
      citationCount: 3,
      sources: ["Crossref"],
      openAccessStatus: "unknown",
      pdfUrl: null,
      officialUrl: "https://example.test/english-paper",
    },
    tags: [],
    note: {
      content: "review methods later",
      updatedAt: "2026-09-12T08:00:00.000Z",
    },
  },
];

test("searches library titles, authors and notes with Chinese, English, empty and no-result keywords", async ({
  page,
}) => {
  const requestedKeywords: Array<string | null> = [];

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        authenticated: true,
        email: "researcher@example.com",
      }),
    });
  });
  await page.route("**/api/library?**", async (route) => {
    const url = new URL(route.request().url());
    const keyword = url.searchParams.get("keyword");
    requestedKeywords.push(keyword);
    const normalizedKeyword = keyword?.trim().toLocaleLowerCase() ?? "";
    const matchedItems = normalizedKeyword
      ? items.filter((item) =>
          [item.paper.title, ...item.paper.authors, item.note?.content].some(
            (field) => field?.toLocaleLowerCase().includes(normalizedKeyword),
          ),
        )
      : items;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ items: matchedItems, tags: [] }),
    });
  });

  await page.goto("/library");
  const libraryList = page.locator(".lit-library-list");
  const searchInput = page.getByLabel("搜索文献库关键词");

  await expect(
    libraryList.getByText("机器学习系统", { exact: true }),
  ).toBeVisible();
  await expect(
    libraryList.getByText("Graph Search Methods", { exact: true }),
  ).toBeVisible();

  await searchInput.fill("机器学习");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(
    libraryList.getByText("机器学习系统", { exact: true }),
  ).toBeVisible();
  await expect(
    libraryList.getByText("Graph Search Methods", { exact: true }),
  ).toHaveCount(0);

  await searchInput.fill("alice");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(
    libraryList.getByText("Graph Search Methods", { exact: true }),
  ).toBeVisible();
  await expect(
    libraryList.getByText("机器学习系统", { exact: true }),
  ).toHaveCount(0);

  await searchInput.fill("");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(
    libraryList.getByText("机器学习系统", { exact: true }),
  ).toBeVisible();
  await expect(
    libraryList.getByText("Graph Search Methods", { exact: true }),
  ).toBeVisible();

  await searchInput.fill("不存在的关键词");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(
    libraryList.getByText("当前筛选下暂无已收藏文献。", { exact: true }),
  ).toBeVisible();
  expect(requestedKeywords).toEqual([
    null,
    "机器学习",
    "alice",
    null,
    "不存在的关键词",
  ]);
});
