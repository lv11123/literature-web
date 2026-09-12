import { expect, test } from "@playwright/test";

const paper = {
  title: "Library page paper",
  authors: ["A. Author"],
  abstract: "A paper saved from the search page.",
  year: 2025,
  venue: "Example Journal",
  identifier: "10.1000/library-page",
  citationCount: 9,
  sources: ["OpenAlex"],
  openAccessStatus: "open",
  pdfUrl: "https://example.test/library-page.pdf",
  officialUrl: "https://example.test/library-page",
};

test("adds a paper to the library and reports a duplicate clearly", async ({
  page,
}) => {
  let saveCount = 0;
  let savedRequestBody: unknown;

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        authenticated: true,
        email: "researcher@example.com",
      }),
    });
  });
  await page.route("**/api/search?**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        papers: [paper],
        total: 1,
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
  await page.route("**/api/library", async (route) => {
    saveCount += 1;
    savedRequestBody = JSON.parse(route.request().postData() ?? "{}");
    await route.fulfill({
      status: saveCount === 1 ? 201 : 409,
      contentType: "application/json",
      body: JSON.stringify(
        saveCount === 1
          ? { ok: true, libraryItemId: "item-1", paperId: "paper-1" }
          : {
              error: {
                code: "duplicate_library_item",
                message: "该文献已在你的文献库中",
              },
            },
      ),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("library page");
  await page.getByRole("button", { name: "搜索文献" }).click();
  await expect(page.getByText("Library page paper")).toBeVisible();

  const addButton = page.getByRole("button", { name: "加入文献库" });
  await addButton.click();
  await expect(page.getByText("已加入文献库", { exact: true })).toBeVisible();
  expect(savedRequestBody).toEqual({ paper });

  await addButton.click();
  await expect(
    page.getByText("该文献已在你的文献库中", { exact: true }),
  ).toBeVisible();
  expect(saveCount).toBe(2);
});
