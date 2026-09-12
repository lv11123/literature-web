import { describe, expect, it } from "vitest";
import {
  getAuthErrorMessage,
  normalizeEmail,
  normalizeOtp,
} from "../src/lib/auth/validation";

describe("email OTP validation", () => {
  it("normalizes valid email input without accepting blank or malformed values", () => {
    expect(normalizeEmail("  Researcher@Example.COM ")).toBe(
      "researcher@example.com",
    );
    expect(normalizeEmail(" ")).toBeNull();
    expect(normalizeEmail("not-an-email")).toBeNull();
    expect(normalizeEmail("user@example.com password")).toBeNull();
  });

  it("accepts exactly six numeric OTP digits", () => {
    expect(normalizeOtp(" 123456 ")).toBe("123456");
    expect(normalizeOtp("12345")).toBeNull();
    expect(normalizeOtp("1234567")).toBeNull();
    expect(normalizeOtp("12a456")).toBeNull();
    expect(normalizeOtp("database-password")).toBeNull();
  });

  it("does not expose provider error details to the client", () => {
    expect(getAuthErrorMessage(new Error("secret token from provider"))).toBe(
      "认证服务暂时不可用，请稍后重试",
    );
  });

  it("rejects an oversized email before sending it to the provider", () => {
    expect(normalizeEmail(`${"a".repeat(310)}@example.com`)).toBeNull();
  });
});
