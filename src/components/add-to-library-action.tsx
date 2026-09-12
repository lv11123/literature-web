"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SearchResultPaper } from "../types/paper";

type AddToLibraryActionProps = {
  paper: SearchResultPaper;
};

type ActionState =
  "idle" | "checking" | "saving" | "saved" | "duplicate" | "error";

export function AddToLibraryAction({ paper }: AddToLibraryActionProps) {
  const router = useRouter();
  const [state, setState] = useState<ActionState>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function handleClick() {
    if (state === "checking" || state === "saving") {
      return;
    }

    setState("checking");
    setMessage(null);

    try {
      const sessionResponse = await fetch("/api/auth/session", {
        cache: "no-store",
      });
      const session = (await sessionResponse.json()) as unknown;
      if (!isAuthenticatedPayload(session)) {
        router.replace("/login");
        return;
      }

      setState("saving");
      const response = await fetch("/api/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paper }),
      });
      const payload = (await response.json()) as unknown;

      if (response.status === 409) {
        setState("duplicate");
        setMessage(getMessage(payload, "该文献已在你的文献库中"));
        return;
      }
      if (!response.ok) {
        setState("error");
        setMessage(getMessage(payload, "加入文献库失败，请稍后重试"));
        return;
      }

      setState("saved");
      setMessage("已加入文献库");
    } catch {
      setState("error");
      setMessage("加入文献库失败，请稍后重试");
    }
  }

  return (
    <span className="lit-library-action">
      <button
        className="lit-secondary-action"
        type="button"
        onClick={() => void handleClick()}
        disabled={state === "checking" || state === "saving"}
      >
        {state === "checking"
          ? "检查登录状态..."
          : state === "saving"
            ? "正在加入..."
            : "加入文献库"}
      </button>
      {message ? (
        <span
          className={`lit-library-action-message lit-library-action-message-${state}`}
          role={state === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          {message}
        </span>
      ) : null}
    </span>
  );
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

function isAuthenticatedPayload(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "authenticated" in value &&
    value.authenticated === true
  );
}
