import { expect, test } from "@playwright/test";

const baseItem = {
  id: "library-item-1",
  readingStatus: "unread",
  createdAt: "2026-09-12T08:00:00.000Z",
  updatedAt: "2026-09-12T08:00:00.000Z",
  paper: {
    title: "Reading status paper",
    authors: ["A. Author"],
    abstract: null,
    year: 2026,
    venue: "Example Journal",
    identifier: "10.1000/reading-status",
    citationCount: 5,
    sources: ["OpenAlex"],
    openAccessStatus: "unknown",
    pdfUrl: null,
    officialUrl: "https://example.test/reading-status",
  },
  tags: [],
  note: null,
};

test("updates one paper's reading status and filters by all three statuses", async ({
  page,
}) => {
  let item = { ...baseItem };
  const requestedStatuses: string[] = [];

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
    const status = url.searchParams.get("readingStatus") ?? "all";
    requestedStatuses.push(status);
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        items: status === "all" || status === item.readingStatus ? [item] : [],
        tags: [],
      }),
    });
  });
  await page.route("**/api/library/items/**", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    item = { ...item, readingStatus: body.readingStatus };
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        item: {
          id: item.id,
          readingStatus: item.readingStatus,
          updatedAt: "2026-09-12T10:00:00.000Z",
        },
      }),
    });
  });

  await page.goto("/library");
  const libraryList = page.locator(".lit-library-list");
  const card = libraryList.locator("ul > li");
  const statusSelect = page.getByLabel("修改 Reading status paper 的阅读状态");

  await expect(statusSelect).toHaveValue("unread");
  await expect(statusSelect.locator("option")).toHaveText([
    "未读",
    "阅读中",
    "已读",
  ]);

  await statusSelect.selectOption("reading");
  await expect(page.getByText("已更新为阅读中", { exact: true })).toBeVisible();
  await expect(statusSelect).toHaveValue("reading");

  await page.getByLabel("阅读状态筛选").selectOption("read");
  await expect(
    libraryList.getByText("当前筛选下暂无已收藏文献。", { exact: true }),
  ).toBeVisible();

  await page.getByLabel("阅读状态筛选").selectOption("reading");
  await expect(
    card.getByText("Reading status paper", { exact: true }),
  ).toBeVisible();
  expect(requestedStatuses).toEqual(["all", "all", "read", "reading"]);
});
