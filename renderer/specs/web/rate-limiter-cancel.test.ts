import { describe, expect, it, vi } from "vitest";
import { RateLimiter } from "@/web/price-check/trade/RateLimiter";

describe("cancellable rate-limited requests", () => {
  it("does not reserve a new slot for a request cancelled while waiting", async () => {
    vi.useFakeTimers();
    try {
      const limiter = new RateLimiter(1, 5);
      await limiter.wait();
      const controller = new AbortController();
      const pending = RateLimiter.waitMulti([limiter], controller.signal);
      const rejected = expect(pending).rejects.toMatchObject({
        name: "AbortError",
      });
      controller.abort();
      await vi.advanceTimersByTimeAsync(5000);
      await rejected;
      expect(limiter.available).toBe(1);
      expect(limiter.queue.value).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
