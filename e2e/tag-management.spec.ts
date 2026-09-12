import { expect, test } from "@playwright/test";

const rootId = "tag-root";
const childId = "tag-child";
const otherId = "tag-other";

test("creates, renames, moves and explicitly deletes hierarchical tags", async ({
  page,
}) => {
  let tags = [
    { id: rootId, name: "根标签", parentId: null },
    { id: childId, name: "子标签", parentId: rootId },
    { id: otherId, name: "其他标签", parentId: null },
  ];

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
      body: JSON.stringify({ items: [], tags }),
    });
  });
  await page.route("**/api/library/tags", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    const created = {
      id: "tag-created",
      name: body.name,
      parentId: body.parentId ?? null,
    };
    tags = [...tags, created];
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ tag: created }),
    });
  });
  await page.route("**/api/library/tags/**", async (route) => {
    const id = route.request().url().split("/").pop();
    const body = JSON.parse(route.request().postData() ?? "{}");
    const tag = tags.find((item) => item.id === id);
    if (!tag) {
      await route.fulfill({ status: 404, body: "not found" });
      return;
    }

    if (route.request().method() === "PATCH") {
      tags = tags.map((item) =>
        item.id === id
          ? {
              ...item,
              name: body.name ?? item.name,
              parentId: Object.prototype.hasOwnProperty.call(body, "parentId")
                ? body.parentId
                : item.parentId,
            }
          : item,
      );
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ tag: tags.find((item) => item.id === id) }),
      });
      return;
    }

    const directChildren = tags.filter((item) => item.parentId === id);
    if (body.childPolicy === "move-children") {
      tags = tags
        .filter((item) => item.id !== id)
        .map((item) =>
          item.parentId === id ? { ...item, parentId: tag.parentId } : item,
        );
    } else if (body.childPolicy === "delete-subtree") {
      const removed = new Set([id, ...directChildren.map((item) => item.id)]);
      tags = tags.filter((item) => !removed.has(item.id));
    } else if (directChildren.length > 0) {
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "child_policy_required",
            message: "该标签包含子标签，请明确选择如何处理子标签",
          },
        }),
      });
      return;
    } else {
      tags = tags.filter((item) => item.id !== id);
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.goto("/library");
  await expect(
    page.locator(".lit-library-tag").filter({ hasText: "根标签" }),
  ).toBeVisible();

  await page.getByLabel("新标签名称").fill("新标签");
  await page.getByLabel("新标签父级").selectOption(otherId);
  await page.getByRole("button", { name: "创建标签" }).click();
  await expect(page.getByText("标签已创建", { exact: true })).toBeVisible();
  await expect(
    page.locator(".lit-library-tag").filter({ hasText: "新标签" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "重命名 根标签" }).click();
  await page.getByLabel("重命名后的标签名称").fill("研究根标签");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(
    page.locator(".lit-library-tag").filter({ hasText: "研究根标签" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "移动 新标签" }).click();
  await page.getByLabel("移动到父标签").selectOption(rootId);
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("标签已移动", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "删除 研究根标签" }).click();
  await expect(
    page.getByText("该标签有子标签，请明确处理方式", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "确认删除标签" }),
  ).toBeDisabled();
  await page.getByLabel("将子标签移到当前标签的上级").check();
  await page.getByRole("button", { name: "确认删除标签" }).click();
  await expect(
    page.getByText("标签已删除，文献未被删除", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".lit-library-tag").filter({ hasText: "子标签" }),
  ).toBeVisible();
  await expect(
    page.locator(".lit-library-tag").filter({ hasText: "新标签" }),
  ).toBeVisible();
});
