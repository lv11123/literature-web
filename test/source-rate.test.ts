import { describe, expect, it, vi } from "vitest";
import {
  CLAIM_SOURCE_RATE_SLOT_FUNCTION,
  PersistentSourceRateLimiter,
  RELEASE_SOURCE_RATE_SLOT_FUNCTION,
  SourceRateLimiterError,
} from "../src/lib/server/rate-limit/source-rate";

describe("persistent source rate limiter", () => {
  it("waits for a database lease and releases it after the source call", async () => {
    let now = 0;
    const calls: string[] = [];
    let claimCount = 0;
    const client = {
      rpc: vi.fn(async (functionName: string) => {
        calls.push(functionName);
        if (functionName === CLAIM_SOURCE_RATE_SLOT_FUNCTION) {
          claimCount += 1;
          return {
            data: [
              claimCount === 2
                ? { acquired: true, retry_after_ms: 0 }
                : { acquired: false, retry_after_ms: 100 },
            ],
            error: null,
          };
        }
        return { data: true, error: null };
      }),
    };
    const limiter = new PersistentSourceRateLimiter(client, {
      now: () => now,
      sleep: async (milliseconds) => {
        now += milliseconds;
      },
      createLeaseToken: () => "lease-1",
      pollIntervalMs: 10,
    });

    await expect(
      limiter.schedule("arXiv", 3_000, async () => "result"),
    ).resolves.toBe("result");
    expect(calls).toEqual([
      CLAIM_SOURCE_RATE_SLOT_FUNCTION,
      CLAIM_SOURCE_RATE_SLOT_FUNCTION,
      RELEASE_SOURCE_RATE_SLOT_FUNCTION,
    ]);
  });

  it("fails closed when the persistent limiter is unavailable", async () => {
    const task = vi.fn();
    const client = {
      rpc: vi.fn(async () => ({
        data: null,
        error: { message: "database unavailable" },
      })),
    };
    const limiter = new PersistentSourceRateLimiter(client);

    await expect(limiter.schedule("Crossref", 1_000, task)).rejects.toEqual(
      expect.objectContaining({
        name: "SourceRateLimiterError",
        status: 503,
      }),
    );
    expect(task).not.toHaveBeenCalled();
  });

  it("stops waiting instead of bypassing a busy lease", async () => {
    let now = 0;
    const client = {
      rpc: vi.fn(async () => ({
        data: [{ acquired: false, retry_after_ms: 100 }],
        error: null,
      })),
    };
    const limiter = new PersistentSourceRateLimiter(client, {
      now: () => now,
      sleep: async (milliseconds) => {
        now += milliseconds;
      },
      maxWaitMs: 200,
      pollIntervalMs: 50,
    });

    await expect(
      limiter.schedule("OpenAlex", 1_000, async () => "never"),
    ).rejects.toBeInstanceOf(SourceRateLimiterError);
  });
});
