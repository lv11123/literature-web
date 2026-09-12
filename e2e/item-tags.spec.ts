import { expect, test } from "@playwright/test";

const rootId = "tag-root";
const childId = "tag-child";

const tags = [
  { id: rootId, name: "人工智能", parentId: null },
  { id: childId, name: "机器学习", parentId: rootId },
];

const firstItem = {
  id: "library-item-1",
  readingStatus: "unread",
  createdAt: "2026-09-12T08:00:00.000Z",
  updatedAt: "2026-09-12T08:00:00.000Z",
  paper: {
    title: "Tagged library paper",
    authors: ["A. Author"],
    abstract: null,
    year: 2026,
    venue: "Example Journal",
    identifier: "10.1000/tagged-library-paper",
    citationCount: 4,
    sources: ["OpenAlex"],
    openAccessStatus: "open",
    pdfUrl: "https://example.test/tagged.pdf",
    officialUrl: "https://example.test/tagged",
  },
  tags: [childId],
  note: null,
};

const secondItem = {
  ...firstItem,
  id: "library-item-2",
  paper: {
    ...firstItem.paper,
    title: "Untagged library paper",
    identifier: "10.1000/untagged-library-paper",
  },
  tags: [] as string[],
};

test("adds and removes hierarchical tags and filters the library by tag", async ({
  page,
}) => {
  let items = [firstItem, secondItem];
  const requestedTagIds: Array<string | null> = [];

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
    const tagId = url.searchParams.get("tagId");
    requestedTagIds.push(tagId);
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        items: tagId
          ? items.filter((item) => item.tags.includes(tagId))
          : items,
        tags,
      }),
    });
  });
  await page.route("**/api/library/items/**", async (route) => {
    const url = new URL(route.request().url());
    const segments = url.pathname.split("/").filter(Boolean);
    const itemId = segments[3];
    const tagIdFromPath = segments[5];

    if (route.request().method() === "POST") {
      const body = JSON.parse(route.request().postData() ?? "{}");
      items = items.map((item) =>
        item.id === itemId
          ? { ...item, tags: [...item.tags, body.tagId] }
          : item,
      );
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, itemId, tagId: body.tagId }),
      });
      return;
    }

    items = items.map((item) =>
      item.id === itemId
        ? {
            ...item,
            tags: item.tags.filter((tagId) => tagId !== tagIdFromPath),
          }
        : item,
    );
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true, itemId, tagId: tagIdFromPath }),
    });
  });

  await page.goto("/library");
  const libraryList = page.locator(".lit-library-list");
  const firstCard = libraryList
    .locator("ul > li")
    .filter({ hasText: "Tagged library paper" });
  await expect(
    firstCard.getByText("Tagged library paper", { exact: true }),
  ).toBeVisible();
  await expect(
    firstCard
      .locator(".lit-library-item-tag")
      .filter({ hasText: "人工智能 / 机器学习" }),
  ).toBeVisible();

  const secondCard = libraryList
    .locator("ul > li")
    .filter({ hasText: "Untagged library paper" });
  await secondCard
    .getByLabel("为 Untagged library paper 添加标签")
    .selectOption(childId);
  await secondCard.getByRole("button", { name: "添加", exact: true }).click();
  await expect(
    secondCard.getByText("标签已添加", { exact: true }),
  ).toBeVisible();
  await expect(
    secondCard
      .locator(".lit-library-item-tag")
      .filter({ hasText: "人工智能 / 机器学习" }),
  ).toBeVisible();

  await secondCard.getByRole("button", { name: "移除标签 机器学习" }).click();
  await expect(
    secondCard.getByText("已移除标签“机器学习”", { exact: true }),
  ).toBeVisible();
  await expect(
    secondCard
      .locator(".lit-library-item-tag")
      .filter({ hasText: "人工智能 / 机器学习" }),
  ).toHaveCount(0);

  await page.getByLabel("标签筛选").selectOption(childId);
  await expect(
    libraryList.getByText("Tagged library paper", { exact: true }),
  ).toBeVisible();
  await expect(
    libraryList.getByText("Untagged library paper", { exact: true }),
  ).toHaveCount(0);
  expect(requestedTagIds).toContain(childId);
});
