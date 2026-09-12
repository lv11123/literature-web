import { expect, test } from "@playwright/test";

test("saves, displays and deletes the current search conditions", async ({
  page,
}) => {
  const savedSearch = {
    id: "70000000-0000-4000-8000-000000000001",
    keyword: " 原语言 keyword ",
    scope: "fulltext",
    sources: ["OpenAlex"],
    year: "all",
    openAccess: "open-only",
    sort: "citations",
    createdAt: "2026-09-12T08:00:00.000Z",
    updatedAt: "2026-09-12T08:00:00.000Z",
  };
  let hasSavedSearch = false;
  let saveRequestBody: unknown = null;

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        authenticated: true,
        email: "researcher@example.com",
      }),
    });
  });
  await page.route("**/api/saved-searches", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          savedSearches: hasSavedSearch ? [savedSearch] : [],
        }),
      });
      return;
    }

    saveRequestBody = route.request().postDataJSON();
    hasSavedSearch = true;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ savedSearch }),
    });
  });
  await page.route("**/api/saved-searches/*", async (route) => {
    expect(route.request().method()).toBe("DELETE");
    hasSavedSearch = false;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true, deletedId: savedSearch.id }),
    });
  });

  await page.goto("/");
  const savedSearchMenu = page.locator("#saved-searches-menu");
  await page.getByRole("button", { name: "保存的检索" }).click();
  await expect(savedSearchMenu).toContainText("暂无已保存检索。");

  await page.getByLabel("输入关键词").fill(" 原语言 keyword ");
  await page.getByRole("button", { name: "OpenAlex", exact: true }).click();
  await page.getByLabel("年份筛选").selectOption("all");
  await page.getByRole("button", { name: "开放获取", exact: true }).click();
  await page.getByRole("button", { name: "全文搜索", exact: true }).click();
  await page.getByRole("button", { name: "更多筛选" }).click();
  await page.getByLabel("排序方式").selectOption("citations");
  await page.getByRole("button", { name: "保存检索" }).click();

  await expect(page.getByText("检索条件已保存")).toBeVisible();
  await expect(savedSearchMenu).toContainText(" 原语言 keyword ");
  expect(saveRequestBody).toEqual({
    keyword: " 原语言 keyword ",
    scope: "fulltext",
    sources: ["OpenAlex"],
    year: "all",
    openAccess: "open-only",
    sort: "citations",
  });

  await savedSearchMenu.getByRole("button", { name: "删除" }).click();
  await expect(page.getByText("已删除保存的检索条件")).toBeVisible();
  await expect(savedSearchMenu).toContainText("暂无已保存检索。");
});
