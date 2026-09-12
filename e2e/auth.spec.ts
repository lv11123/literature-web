import { expect, test } from "@playwright/test";

test("sends and verifies an email OTP without collecting a password", async ({
  page,
}) => {
  const requests: Array<{ url: string; body: unknown }> = [];

  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ authenticated: false, email: null }),
    });
  });
  await page.route("**/api/auth/send-code", async (route) => {
    requests.push({
      url: route.request().url(),
      body: JSON.parse(route.request().postData() ?? "{}"),
    });
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });
  await page.route("**/api/auth/verify-code", async (route) => {
    requests.push({
      url: route.request().url(),
      body: JSON.parse(route.request().postData() ?? "{}"),
    });
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.goto("/login");
  await page.getByLabel("邮箱地址").fill("researcher@example.com");
  await page.getByRole("button", { name: "发送验证码" }).click();
  await expect(page.getByRole("textbox", { name: "邮箱验证码" })).toBeVisible();
  await expect(
    page.getByText("验证码已发送，请检查邮箱。", { exact: true }),
  ).toBeVisible();

  await page.getByRole("textbox", { name: "邮箱验证码" }).fill("123456");
  await page.getByRole("button", { name: "验证并登录" }).click();
  await expect(page.getByText("登录成功。", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "退出登录" })).toBeVisible();

  expect(requests).toEqual([
    {
      url: expect.stringContaining("/api/auth/send-code"),
      body: { email: "researcher@example.com" },
    },
    {
      url: expect.stringContaining("/api/auth/verify-code"),
      body: { email: "researcher@example.com", token: "123456" },
    },
  ]);
  expect(JSON.stringify(requests)).not.toContain("password");
  expect(JSON.stringify(requests)).not.toContain("database");
});

test("shows send and verify errors and can sign out", async ({ page }) => {
  let sendCodeShouldSucceed = false;
  let verifyCodeShouldSucceed = false;
  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ authenticated: false, email: null }),
    });
  });
  await page.route("**/api/auth/send-code", async (route) => {
    if (!sendCodeShouldSucceed) {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: { message: "发送验证码失败，请稍后重试" },
        }),
      });
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.goto("/login");
  await page.getByLabel("邮箱地址").fill("researcher@example.com");
  await page.getByRole("button", { name: "发送验证码" }).click();
  await expect(page.locator(".lit-auth-error")).toHaveText(
    "发送验证码失败，请稍后重试",
  );

  sendCodeShouldSucceed = true;
  await page.route("**/api/auth/verify-code", async (route) => {
    if (!verifyCodeShouldSucceed) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          error: { message: "验证码无效或已过期，请重新获取" },
        }),
      });
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.getByRole("button", { name: "发送验证码" }).click();
  await page.getByRole("textbox", { name: "邮箱验证码" }).fill("000000");
  await page.getByRole("button", { name: "验证并登录" }).click();
  await expect(page.locator(".lit-auth-error")).toHaveText(
    "验证码无效或已过期，请重新获取",
  );

  verifyCodeShouldSucceed = true;
  await page.getByRole("textbox", { name: "邮箱验证码" }).fill("123456");
  await page.getByRole("button", { name: "验证并登录" }).click();

  await page.route("**/api/auth/sign-out", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page.getByText("已退出登录。", { exact: true })).toBeVisible();
  await expect(page.getByLabel("邮箱地址")).toBeVisible();
});
