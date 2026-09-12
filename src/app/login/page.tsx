"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type AuthStep = "email" | "code" | "authenticated";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<AuthStep>("email");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then(async (response) => (response.ok ? response.json() : null))
      .then((payload: unknown) => {
        if (!active || !isSessionPayload(payload) || !payload.authenticated) {
          return;
        }
        setStep("authenticated");
        setEmail(payload.email ?? "");
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  async function handleSendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const payload = await readResponse(response);
      if (!response.ok) {
        throw new Error(getMessage(payload, "发送验证码失败，请稍后重试"));
      }

      setStep("code");
      setMessage("验证码已发送，请检查邮箱。");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "发送验证码失败，请稍后重试",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleVerifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: code }),
      });
      const payload = await readResponse(response);
      if (!response.ok) {
        throw new Error(getMessage(payload, "验证码无效或已过期，请重新获取"));
      }

      setStep("authenticated");
      setCode("");
      setMessage("登录成功。");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "验证码无效或已过期，请重新获取",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSignOut() {
    setError(null);
    setMessage(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/sign-out", { method: "POST" });
      const payload = await readResponse(response);
      if (!response.ok) {
        throw new Error(getMessage(payload, "退出登录失败，请稍后重试"));
      }

      setStep("email");
      setEmail("");
      setMessage("已退出登录。");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "退出登录失败，请稍后重试",
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="lit-page">
      <div className="lit-shell">
        <header className="lit-topbar">
          <div className="lit-brand">
            <div className="lit-logo" aria-hidden="true">
              <span>文</span>
            </div>
            <strong>文献台</strong>
          </div>
          <div className="lit-top-actions">
            <Link className="lit-login" href="/">
              返回发现文献
            </Link>
          </div>
        </header>

        <main className="lit-auth-main" aria-labelledby="login-title">
          <section className="lit-auth-panel">
            <p className="lit-auth-eyebrow">个人文献库</p>
            <h1 id="login-title">邮箱验证码登录</h1>
            <p className="lit-auth-intro">
              登录后可以同步和管理你的文献。我们不收集任何第三方文献数据库账号、密码或会话信息。
            </p>

            {step === "authenticated" ? (
              <div className="lit-auth-success" role="status">
                <strong>已登录</strong>
                {email ? <span>{email}</span> : null}
                <button
                  className="lit-primary"
                  type="button"
                  onClick={handleSignOut}
                  disabled={isLoading}
                >
                  {isLoading ? "正在退出..." : "退出登录"}
                </button>
              </div>
            ) : step === "code" ? (
              <form className="lit-auth-form" onSubmit={handleVerifyCode}>
                <label>
                  <span>验证码</span>
                  <input
                    aria-label="邮箱验证码"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="输入 6 位验证码"
                    required
                  />
                </label>
                <button
                  className="lit-primary"
                  type="submit"
                  disabled={isLoading}
                >
                  {isLoading ? "正在验证..." : "验证并登录"}
                </button>
                <button
                  className="lit-auth-secondary"
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                    setError(null);
                    setMessage(null);
                  }}
                >
                  更换邮箱
                </button>
              </form>
            ) : (
              <form className="lit-auth-form" onSubmit={handleSendCode}>
                <label>
                  <span>邮箱地址</span>
                  <input
                    aria-label="邮箱地址"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.com"
                    required
                  />
                </label>
                <button
                  className="lit-primary"
                  type="submit"
                  disabled={isLoading}
                >
                  {isLoading ? "正在发送..." : "发送验证码"}
                </button>
              </form>
            )}

            {message ? (
              <p className="lit-auth-message" role="status" aria-live="polite">
                {message}
              </p>
            ) : null}
            {error ? (
              <p className="lit-auth-error" role="alert">
                {error}
              </p>
            ) : null}
          </section>
        </main>
      </div>
    </div>
  );
}

async function readResponse(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function getMessage(value: unknown, fallback: string): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "message" in value.error &&
    typeof value.error.message === "string"
  ) {
    return value.error.message;
  }
  return fallback;
}

function isSessionPayload(
  value: unknown,
): value is { authenticated: boolean; email: string | null } {
  return (
    typeof value === "object" &&
    value !== null &&
    "authenticated" in value &&
    typeof value.authenticated === "boolean" &&
    "email" in value &&
    (typeof value.email === "string" || value.email === null)
  );
}
