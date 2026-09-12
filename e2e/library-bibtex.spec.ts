import { expect, test } from "@playwright/test";

const items = [
  {
    id: "library-item-1",
    readingStatus: "unread",
    createdAt: "2026-09-12T08:00:00.000Z",
    updatedAt: "2026-09-12T08:00:00.000Z",
    paper: {
      title: "Selected paper",
      authors: ["Ada Lovelace"],
      abstract: "A selected abstract.",
      year: 2026,
      venue: "Example Journal",
      identifier: "10.1000/selected",
      citationCount: 2,
      sources: ["OpenAlex"],
      openAccessStatus: "unknown",
      pdfUrl: null,
      officialUrl: "https://example.test/selected",
    },
    tags: [],
    note: null,
  },
  {
    id: "library-item-2",
    readingStatus: "reading",
    createdAt: "2026-09-12T08:00:00.000Z",
    updatedAt: "2026-09-12T08:00:00.000Z",
    paper: {
      title: "中文 & 特殊_标题",
      authors: [],
      abstract: null,
      year: null,
      venue: null,
      identifier: null,
      citationCount: null,
      sources: ["Crossref"],
      openAccessStatus: "unknown",
      pdfUrl: null,
      officialUrl: null,
    },
    tags: [],
    note: null,
  },
  {
    id: "library-item-3",
    readingStatus: "read",
    createdAt: "2026-09-12T08:00:00.000Z",
    updatedAt: "2026-09-12T08:00:00.000Z",
    paper: {
      title: "Do not export this paper",
      authors: ["Other Author"],
      abstract: null,
      year: 2024,
      venue: "Other Venue",
      identifier: "arXiv:2401.00001",
      citationCount: 0,
      sources: ["arXiv"],
      openAccessStatus: "open",
      pdfUrl: "https://example.test/not-selected.pdf",
      officialUrl: "https://example.test/not-selected",
    },
    tags: [],
    note: null,
  },
];

test("exports only the selected current library papers as BibTeX", async ({
  page,
}) => {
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
      body: JSON.stringify({ items, tags: [] }),
    });
  });

  await page.goto("/library");
  const exportButton = page.getByRole("button", {
    name: "导出选中文献 BibTeX",
    exact: true,
  });
  await expect(exportButton).toBeDisabled();

  await page.getByLabel("选择 Selected paper").check();
  await page.getByLabel("选择 中文 & 特殊_标题").check();
  await expect(page.getByText("2 篇已选择", { exact: true })).toBeVisible();
  await expect(exportButton).toBeEnabled();

  const downloadPromise = page.waitForEvent("download");
  await exportButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("selected-literature.bib");
  const stream = await download.createReadStream();
  expect(stream).not.toBeNull();
  let content = "";
  if (stream) {
    for await (const chunk of stream) {
      content += chunk.toString();
    }
  }

  expect(content).toContain("title = {Selected paper}");
  expect(content).toContain("title = {中文 \\& 特殊\\_标题}");
  expect(content).not.toContain("Do not export this paper");
  expect(content.match(/@misc\{/g)).toHaveLength(2);
  expect(content).not.toContain("author = {}\,");
});

test("exports only the selected current library papers as RIS", async ({
  page,
}) => {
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
      body: JSON.stringify({ items, tags: [] }),
    });
  });

  await page.goto("/library");
  const exportButton = page.getByRole("button", {
    name: "导出选中文献 RIS",
    exact: true,
  });
  await expect(exportButton).toBeDisabled();

  await page.getByLabel("选择 Selected paper").check();
  await page.getByLabel("选择 中文 & 特殊_标题").check();
  await expect(page.getByText("2 篇已选择", { exact: true })).toBeVisible();
  await expect(exportButton).toBeEnabled();

  const downloadPromise = page.waitForEvent("download");
  await exportButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("selected-literature.ris");
  const stream = await download.createReadStream();
  expect(stream).not.toBeNull();
  let content = "";
  if (stream) {
    for await (const chunk of stream) {
      content += chunk.toString();
    }
  }

  expect(content).toContain("TI  - Selected paper");
  expect(content).toContain("TI  - 中文 & 特殊_标题");
  expect(content).not.toContain("Do not export this paper");
  expect(content.match(/^TY  - /gm)).toHaveLength(2);
  expect(content.match(/^ER  -$/gm)).toHaveLength(2);
  expect(content).not.toMatch(/^AU  -\s*$/m);
  expect(content).not.toMatch(/^AB  -\s*$/m);
  expect(content).not.toMatch(/^PY  -\s*$/m);
  expect(content).not.toMatch(/^DO  -\s*$/m);
  expect(content).not.toMatch(/^ID  -\s*$/m);
  expect(content).not.toMatch(/^UR  -\s*$/m);
});
