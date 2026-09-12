import { describe, expect, it, vi } from "vitest";
import {
  ANONYMOUS_SEARCH_DAILY_LIMIT,
  AnonymousSearchLimiter,
  type AnonymousSearchUsageStore,
  hashAnonymousClientIdentifier,
  InMemoryAnonymousSearchUsageStore,
} from "../src/lib/server/limits/anonymous-search";

const clientIdentifier = "203.0.113.42";

describe("anonymous search limiter", () => {
  it("allows 20 searches and rejects the 21st search", async () => {
    const limiter = new AnonymousSearchLimiter(
      new InMemoryAnonymousSearchUsageStore(),
      {
        salt: "test-only-salt",
        now: () => Date.UTC(2026, 8, 12, 12),
      },
    );

    for (
      let attempt = 1;
      attempt <= ANONYMOUS_SEARCH_DAILY_LIMIT;
      attempt += 1
    ) {
      await expect(
        limiter.checkAndConsume({
          isAuthenticated: false,
          clientIdentifier,
        }),
      ).resolves.toMatchObject({
        allowed: true,
        reason: "within_limit",
        count: attempt,
        remaining: ANONYMOUS_SEARCH_DAILY_LIMIT - attempt,
      });
    }

    await expect(
      limiter.checkAndConsume({
        isAuthenticated: false,
        clientIdentifier,
      }),
    ).resolves.toMatchObject({
      allowed: false,
      reason: "daily_limit_reached",
      count: 20,
      remaining: 0,
      resetAt: "2026-09-13T00:00:00.000Z",
    });
  });

  it("resets the counter on the next UTC day", async () => {
    let now = Date.UTC(2026, 8, 12, 23, 59, 59);
    const limiter = new AnonymousSearchLimiter(
      new InMemoryAnonymousSearchUsageStore(),
      { salt: "test-only-salt", now: () => now },
    );

    for (let attempt = 0; attempt < 20; attempt += 1) {
      await limiter.checkAndConsume({
        isAuthenticated: false,
        clientIdentifier,
      });
    }
    await expect(
      limiter.checkAndConsume({
        isAuthenticated: false,
        clientIdentifier,
      }),
    ).resolves.toMatchObject({ allowed: false, count: 20 });

    now = Date.UTC(2026, 8, 13, 0, 0, 1);
    await expect(
      limiter.checkAndConsume({
        isAuthenticated: false,
        clientIdentifier,
      }),
    ).resolves.toMatchObject({
      allowed: true,
      reason: "within_limit",
      count: 1,
      remaining: 19,
      resetAt: "2026-09-14T00:00:00.000Z",
    });
  });

  it("does not count authenticated users", async () => {
    const incrementIfBelow = vi.fn();
    const store: AnonymousSearchUsageStore = { incrementIfBelow };
    const limiter = new AnonymousSearchLimiter(store, {
      salt: "test-only-salt",
    });

    await expect(
      limiter.checkAndConsume({ isAuthenticated: true }),
    ).resolves.toEqual({
      allowed: true,
      reason: "authenticated",
      count: null,
      remaining: null,
      resetAt: null,
    });
    expect(incrementIfBelow).not.toHaveBeenCalled();
  });

  it("stores only a salted hash and UTC day, never the raw client identifier", async () => {
    const incrementIfBelow = vi.fn().mockResolvedValue({
      count: 1,
      incremented: true,
    });
    const store: AnonymousSearchUsageStore = { incrementIfBelow };
    const limiter = new AnonymousSearchLimiter(store, {
      salt: "test-only-salt",
      now: () => Date.UTC(2026, 8, 12, 12),
    });

    await limiter.checkAndConsume({
      isAuthenticated: false,
      clientIdentifier,
    });

    const [storedHash, storedDay, storedLimit] =
      incrementIfBelow.mock.calls[0]!;
    expect(storedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedHash).not.toBe(clientIdentifier);
    expect(storedDay).toBe("2026-09-12");
    expect(storedLimit).toBe(20);
    expect(incrementIfBelow.mock.calls[0]).not.toContain(clientIdentifier);
    expect(
      hashAnonymousClientIdentifier(clientIdentifier, "other-salt"),
    ).not.toBe(storedHash);
  });

  it("requires a client identifier only for anonymous attempts", async () => {
    const limiter = new AnonymousSearchLimiter(
      new InMemoryAnonymousSearchUsageStore(),
      { salt: "test-only-salt" },
    );

    await expect(
      limiter.checkAndConsume({ isAuthenticated: false }),
    ).rejects.toThrow("client identifier is required");
  });

  it("rejects an invalid configured daily limit", () => {
    expect(
      () =>
        new AnonymousSearchLimiter(new InMemoryAnonymousSearchUsageStore(), {
          salt: "test-only-salt",
          dailyLimit: 0,
        }),
    ).toThrow("daily limit must be a positive integer");
  });
});
