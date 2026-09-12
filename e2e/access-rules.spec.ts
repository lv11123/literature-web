import { expect, test } from "@playwright/test";

const paper = {
  title: "Access rule paper",
  authors: ["A. Author"],
  abstract: "A paper used to verify anonymous access.",
  year: 2025,
  venue: "Example Journal",
  identifier: "10.1000/access-rule",
  citationCount: 3,
  sources: ["OpenAlex"],
  openAccessStatus: "open",
  pdfUrl: "https://example.test/access-rule.pdf",
  officialUrl: "https://example.test/access-rule",
};

test("redirects an anonymous user from the personal library to login", async ({
  page,
}) => {
  await page.goto("/library");

  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "邮箱验证码登录" }),
  ).toBeVisible();
});

test("anonymous favorite goes to standalone login without replaying after login", async ({
  page,
}) => {
  const replayedRequests: string[] = [];

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ authenticated: false, email: null }),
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
    replayedRequests.push(route.request().url());
    await route.fulfill({ status: 500, body: "unexpected replay" });
  });
  await page.route("**/api/auth/send-code", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });
  await page.route("**/api/auth/verify-code", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.goto("/");
  await page.getByLabel("输入关键词").fill("access rule");
  await page.getByRole("button", { name: "搜索文献" }).click();
  await expect(page.getByText("Access rule paper")).toBeVisible();
  await page.getByRole("button", { name: "加入文献库" }).click();

  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("邮箱地址").fill("researcher@example.com");
  await page.getByRole("button", { name: "发送验证码" }).click();
  await page.getByRole("textbox", { name: "邮箱验证码" }).fill("123456");
  await page.getByRole("button", { name: "验证并登录" }).click();

  await expect(page.getByText("登录成功。", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect(replayedRequests).toEqual([]);
});

test("anonymous saved-search action goes to login without carrying an action", async ({
  page,
}) => {
  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ authenticated: false, email: null }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "保存检索" }).click();

  await expect(page).toHaveURL(/\/login$/);
  expect(new URL(page.url()).search).toBe("");
});
