import { randomUUID } from "node:crypto";

export const CLAIM_SOURCE_RATE_SLOT_FUNCTION = "claim_source_rate_slot";
export const RELEASE_SOURCE_RATE_SLOT_FUNCTION = "release_source_rate_slot";

export type SourceRateRpcClient = {
  rpc: (
    functionName: string,
    args: Record<string, unknown>,
  ) => Promise<{
    data: unknown;
    error: { message?: string } | null;
  }>;
};

export type SourceRateLimiterOptions = {
  sleep?: (milliseconds: number) => Promise<void>;
  now?: () => number;
  createLeaseToken?: () => string;
  pollIntervalMs?: number;
  maxWaitMs?: number;
};

export class SourceRateLimiterError extends Error {
  constructor(
    message: string,
    public readonly status: 429 | 503 = 503,
  ) {
    super(message);
    this.name = "SourceRateLimiterError";
  }
}

export class PersistentSourceRateLimiter {
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly now: () => number;
  private readonly createLeaseToken: () => string;
  private readonly pollIntervalMs: number;
  private readonly maxWaitMs: number;

  constructor(
    private readonly client: SourceRateRpcClient,
    options: SourceRateLimiterOptions = {},
  ) {
    this.sleep = options.sleep ?? sleep;
    this.now = options.now ?? (() => Date.now());
    this.createLeaseToken = options.createLeaseToken ?? randomUUID;
    this.pollIntervalMs = options.pollIntervalMs ?? 250;
    this.maxWaitMs = options.maxWaitMs ?? 8_000;

    if (!Number.isInteger(this.pollIntervalMs) || this.pollIntervalMs <= 0) {
      throw new Error("Source rate limiter poll interval must be positive");
    }
    if (!Number.isInteger(this.maxWaitMs) || this.maxWaitMs <= 0) {
      throw new Error("Source rate limiter max wait must be positive");
    }
  }

  async schedule<T>(
    source: string,
    intervalMs: number,
    task: () => Promise<T>,
    leaseMs = 60_000,
  ): Promise<T> {
    if (!source.trim()) {
      throw new Error("Source rate limiter source is required");
    }
    if (!Number.isInteger(intervalMs) || intervalMs < 0) {
      throw new Error("Source rate limiter interval must be non-negative");
    }
    if (!Number.isInteger(leaseMs) || leaseMs <= 0) {
      throw new Error("Source rate limiter lease must be positive");
    }

    const leaseToken = this.createLeaseToken();
    const deadline = this.now() + this.maxWaitMs;

    while (true) {
      const claim = await this.claim(source, intervalMs, leaseMs, leaseToken);
      if (claim.acquired) {
        break;
      }

      const remainingMs = deadline - this.now();
      if (remainingMs <= 0) {
        throw new SourceRateLimiterError(
          `${source} rate limit queue is full`,
          429,
        );
      }

      await this.sleep(
        Math.min(
          remainingMs,
          Math.max(this.pollIntervalMs, claim.retryAfterMs),
        ),
      );
    }

    try {
      return await task();
    } finally {
      await this.release(source, leaseToken);
    }
  }

  private async claim(
    source: string,
    intervalMs: number,
    leaseMs: number,
    leaseToken: string,
  ): Promise<{ acquired: boolean; retryAfterMs: number }> {
    const { data, error } = await this.client.rpc(
      CLAIM_SOURCE_RATE_SLOT_FUNCTION,
      {
        p_source: source,
        p_interval_ms: intervalMs,
        p_lease_ms: leaseMs,
        p_lease_token: leaseToken,
      },
    );
    if (error) {
      throw new SourceRateLimiterError(
        "Persistent source rate limiter is unavailable",
      );
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!isRecord(row) || typeof row.acquired !== "boolean") {
      throw new SourceRateLimiterError(
        "Persistent source rate limiter returned an invalid response",
      );
    }

    return {
      acquired: row.acquired,
      retryAfterMs:
        typeof row.retry_after_ms === "number" &&
        Number.isFinite(row.retry_after_ms) &&
        row.retry_after_ms >= 0
          ? Math.ceil(row.retry_after_ms)
          : this.pollIntervalMs,
    };
  }

  private async release(source: string, leaseToken: string): Promise<void> {
    try {
      await this.client.rpc(RELEASE_SOURCE_RATE_SLOT_FUNCTION, {
        p_source: source,
        p_lease_token: leaseToken,
      });
    } catch {
      // The database lease has an expiry, so a release failure cannot unlock it forever.
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
