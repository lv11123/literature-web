import { expect, test } from "@playwright/test";

const paper = {
  id: "library-item-1",
  readingStatus: "unread",
  createdAt: "2026-09-12T08:00:00.000Z",
  updatedAt: "2026-09-12T08:00:00.000Z",
  paper: {
    title: "Markdown note paper",
    authors: ["A. Author"],
    abstract: null,
    year: 2026,
    venue: "Example Journal",
    identifier: "10.1000/markdown-note",
    citationCount: 2,
    sources: ["OpenAlex"],
    openAccessStatus: "unknown",
    pdfUrl: null,
    officialUrl: "https://example.test/markdown-note",
  },
  tags: [],
  note: null,
};

test("auto-saves a Markdown note and restores it after reopening", async ({
  page,
}) => {
  let noteContent = "";
  const updatedAt = "2026-09-12T10:00:00.000Z";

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
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            ...paper,
            note: noteContent ? { content: noteContent, updatedAt } : null,
          },
        ],
        tags: [],
      }),
    });
  });
  await page.route("**/api/library/items/**", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    noteContent = body.content;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        note: {
          libraryItemId: paper.id,
          content: noteContent,
          updatedAt,
        },
      }),
    });
  });

  const markdown =
    "# 研究笔记\n\n<script>alert('xss')</script>\n[危险链接](javascript:alert(1))";

  await page.goto("/library");
  const editor = page.getByLabel("Markdown笔记编辑器");
  await expect(editor).toHaveValue("");
  await editor.fill(markdown);
  await expect(page.getByText("已自动保存", { exact: true })).toBeVisible();
  const scriptContents = await page.locator("script").allTextContents();
  expect(scriptContents.some((script) => script.includes("alert('xss')"))).toBe(
    false,
  );
  expect(noteContent).toBe(markdown);

  await page.reload();
  await expect(page.getByLabel("Markdown笔记编辑器")).toHaveValue(markdown);
  const reopenedScriptContents = await page.locator("script").allTextContents();
  expect(
    reopenedScriptContents.some((script) => script.includes("alert('xss')")),
  ).toBe(false);
});
