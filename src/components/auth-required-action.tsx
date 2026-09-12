"use client";

import { useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";

type AuthRequiredActionProps = {
  label: string;
  className?: string;
  onAuthenticated?: () => void;
};

export function AuthRequiredAction({
  label,
  className,
  onAuthenticated,
}: AuthRequiredActionProps) {
  const router = useRouter();
  const [isChecking, setIsChecking] = useState(false);

  async function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (isChecking) {
      return;
    }

    setIsChecking(true);
    try {
      const response = await fetch("/api/auth/session", {
        cache: "no-store",
      });
      const payload = (await response.json()) as unknown;
      if (!isAuthenticatedPayload(payload)) {
        // Do not preserve or replay the action after the separate login flow.
        router.replace("/login");
        return;
      }

      onAuthenticated?.();
    } catch {
      router.replace("/login");
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <button
      className={className}
      type="button"
      onClick={handleClick}
      disabled={isChecking}
    >
      {isChecking ? "检查登录状态..." : label}
    </button>
  );
}

function isAuthenticatedPayload(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "authenticated" in value &&
    value.authenticated === true
  );
}
