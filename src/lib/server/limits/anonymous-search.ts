import { createHmac } from "node:crypto";

export const ANONYMOUS_SEARCH_DAILY_LIMIT = 20 as const;

export type AnonymousSearchUsageUpdate = {
  count: number;
  incremented: boolean;
};

export interface AnonymousSearchUsageStore {
  incrementIfBelow(
    clientHash: string,
    day: string,
    limit: number,
  ): Promise<AnonymousSearchUsageUpdate>;
}

export type AnonymousSearchAttempt = {
  isAuthenticated: boolean;
  clientIdentifier?: string | null;
};

export type AnonymousSearchAttemptResult = {
  allowed: boolean;
  reason: "authenticated" | "within_limit" | "daily_limit_reached";
  count: number | null;
  remaining: number | null;
  resetAt: string | null;
};

export type AnonymousSearchLimiterOptions = {
  salt?: string;
  dailyLimit?: number;
  now?: () => number;
};

export function hashAnonymousClientIdentifier(
  clientIdentifier: string,
  salt: string,
): string {
  const normalizedIdentifier = clientIdentifier.trim();
  const normalizedSalt = salt.trim();
  if (!normalizedIdentifier) {
    throw new Error("Anonymous search client identifier is required");
  }
  if (!normalizedSalt) {
    throw new Error("ANONYMOUS_SEARCH_HASH_SALT is required");
  }

  return createHmac("sha256", normalizedSalt)
    .update(normalizedIdentifier, "utf8")
    .digest("hex");
}

export function getUtcDay(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export class AnonymousSearchLimiter {
  private readonly now: () => number;
  private readonly salt: string;
  private readonly dailyLimit: number;

  constructor(
    private readonly store: AnonymousSearchUsageStore,
    options: AnonymousSearchLimiterOptions = {},
  ) {
    const salt = options.salt ?? process.env.ANONYMOUS_SEARCH_HASH_SALT;
    if (!salt?.trim()) {
      throw new Error("ANONYMOUS_SEARCH_HASH_SALT is required");
    }
    if (
      options.dailyLimit !== undefined &&
      (!Number.isInteger(options.dailyLimit) || options.dailyLimit <= 0)
    ) {
      throw new Error(
        "Anonymous search daily limit must be a positive integer",
      );
    }

    this.now = options.now ?? (() => Date.now());
    this.salt = salt;
    this.dailyLimit = options.dailyLimit ?? ANONYMOUS_SEARCH_DAILY_LIMIT;
  }

  async checkAndConsume(
    attempt: AnonymousSearchAttempt,
  ): Promise<AnonymousSearchAttemptResult> {
    if (attempt.isAuthenticated) {
      return {
        allowed: true,
        reason: "authenticated",
        count: null,
        remaining: null,
        resetAt: null,
      };
    }

    const clientIdentifier = attempt.clientIdentifier?.trim();
    if (!clientIdentifier) {
      throw new Error("Anonymous search client identifier is required");
    }

    const now = this.now();
    const day = getUtcDay(now);
    const clientHash = hashAnonymousClientIdentifier(
      clientIdentifier,
      this.salt,
    );
    const update = await this.store.incrementIfBelow(
      clientHash,
      day,
      this.dailyLimit,
    );

    return {
      allowed: update.incremented,
      reason: update.incremented ? "within_limit" : "daily_limit_reached",
      count: update.count,
      remaining: Math.max(this.dailyLimit - update.count, 0),
      resetAt: new Date(getNextUtcMidnight(now)).toISOString(),
    };
  }
}

export class InMemoryAnonymousSearchUsageStore implements AnonymousSearchUsageStore {
  private readonly entries = new Map<
    string,
    { clientHash: string; day: string; count: number }
  >();

  async incrementIfBelow(
    clientHash: string,
    day: string,
    limit: number,
  ): Promise<AnonymousSearchUsageUpdate> {
    this.removePreviousDays(day);
    const key = `${day}:${clientHash}`;
    const current = this.entries.get(key)?.count ?? 0;
    if (current >= limit) {
      return { count: current, incremented: false };
    }

    const count = current + 1;
    this.entries.set(key, { clientHash, day, count });
    return { count, incremented: true };
  }

  private removePreviousDays(currentDay: string): void {
    for (const [key, entry] of this.entries) {
      if (entry.day !== currentDay) {
        this.entries.delete(key);
      }
    }
  }
}

function getNextUtcMidnight(timestamp: number): number {
  const date = new Date(timestamp);
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
  );
}
