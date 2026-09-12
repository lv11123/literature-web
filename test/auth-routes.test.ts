import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: {
    signInWithOtp: vi.fn(),
    verifyOtp: vi.fn(),
    signOut: vi.fn(),
    getUser: vi.fn(),
  },
  cookieStore: {
    getAll: vi.fn(() => []),
    set: vi.fn(),
  },
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({ auth: mocks.auth })),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => mocks.cookieStore),
}));

import { GET as getSession } from "../src/app/api/auth/session/route";
import { POST as sendCode } from "../src/app/api/auth/send-code/route";
import { POST as signOut } from "../src/app/api/auth/sign-out/route";
import { POST as verifyCode } from "../src/app/api/auth/verify-code/route";

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.test";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
  vi.clearAllMocks();
});

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("authentication route handlers", () => {
  it("validates email before asking Supabase to send the OTP", async () => {
    const response = await sendCode(jsonRequest({ email: "not-an-email" }));

    expect(response.status).toBe(400);
    expect(mocks.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("sends only the normalized email to Supabase Auth", async () => {
    mocks.auth.signInWithOtp.mockResolvedValue({ error: null });

    const response = await sendCode(
      jsonRequest({
        email: " Researcher@Example.COM ",
        password: "must-not-be-collected",
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "researcher@example.com",
      options: { shouldCreateUser: true },
    });
  });

  it("verifies a six-digit OTP and returns a safe error for invalid codes", async () => {
    mocks.auth.verifyOtp.mockResolvedValue({
      error: new Error("invalid otp"),
    });

    const response = await verifyCode(
      jsonRequest({ email: "researcher@example.com", token: "000000" }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { message: "验证码无效或已过期，请重新获取" },
    });
    expect(mocks.auth.verifyOtp).toHaveBeenCalledWith({
      email: "researcher@example.com",
      token: "000000",
      type: "email",
    });
  });

  it("reports the current product session and signs it out", async () => {
    mocks.auth.getUser.mockResolvedValue({
      data: { user: { email: "researcher@example.com" } },
    });
    mocks.auth.signOut.mockResolvedValue({ error: null });

    const sessionResponse = await getSession();
    const signOutResponse = await signOut();

    expect(await sessionResponse.json()).toEqual({
      authenticated: true,
      email: "researcher@example.com",
    });
    expect(signOutResponse.status).toBe(200);
    expect(mocks.auth.signOut).toHaveBeenCalledOnce();
  });
});
