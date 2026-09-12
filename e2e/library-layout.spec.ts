import { expect, test } from "@playwright/test";

const unreadPaper = {
  id: "library-item-1",
  readingStatus: "unread",
  createdAt: "2026-09-12T08:00:00.000Z",
  updatedAt: "2026-09-12T08:00:00.000Z",
  paper: {
    title: "Hierarchical library layout paper",
    authors: ["A. Author", "B. Researcher"],
    abstract: "A saved paper shown in the library list.",
    year: 2025,
    venue: "Example Journal",
    identifier: "10.1000/library-layout",
    citationCount: 18,
    sources: ["OpenAlex", "Crossref"],
    openAccessStatus: "open",
    pdfUrl: "https://example.test/library-layout.pdf",
    officialUrl: "https://example.test/library-layout",
  },
  tags: ["tag-ai"],
  note: {
    content: "记录这篇文献与当前研究方向的关系。",
    updatedAt: "2026-09-12T08:30:00.000Z",
  },
};

const readPaper = {
  ...unreadPaper,
  id: "library-item-2",
  readingStatus: "read",
  paper: {
    ...unreadPaper.paper,
    title: "Read library paper",
    identifier: "10.1000/read-library-paper",
  },
  tags: ["tag-method"],
  note: null,
};

test("renders the library layout and filters by reading status", async ({
  page,
}) => {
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
    const items = status === "read" ? [readPaper] : [unreadPaper, readPaper];
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        items,
        tags: [
          { id: "tag-ai", name: "人工智能", parentId: null },
          { id: "tag-model", name: "模型", parentId: "tag-ai" },
          { id: "tag-method", name: "方法", parentId: null },
        ],
      }),
    });
  });

  await page.goto("/library");

  await expect(page.getByRole("heading", { name: "我的文献库" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "标签" })).toBeVisible();
  await expect(
    page.locator(".lit-library-tag").filter({ hasText: "人工智能" }),
  ).toBeVisible();
  await expect(
    page.locator(".lit-library-tag").filter({ hasText: "模型" }),
  ).toBeVisible();
  await expect(
    page
      .getByText("Hierarchical library layout paper", { exact: true })
      .first(),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "个人笔记" })).toBeVisible();
  await expect(
    page.getByText("记录这篇文献与当前研究方向的关系。", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Markdown笔记编辑器")).toHaveValue(
    "记录这篇文献与当前研究方向的关系。",
  );

  await page.screenshot({
    path: "library-layout-screenshot.png",
    fullPage: true,
  });

  await page.getByLabel("阅读状态筛选").selectOption("read");
  await expect(
    page.locator(".lit-library-list").getByText("Read library paper"),
  ).toBeVisible();
  await expect(
    page.getByText("Hierarchical library layout paper", { exact: true }),
  ).toHaveCount(0);
  expect(requestedStatuses).toEqual(["all", "read"]);
});
