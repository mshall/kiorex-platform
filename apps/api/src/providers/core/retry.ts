/** Retry with FULL-JITTER exponential backoff: delay = random(0, min(cap, base * 2^attempt)). Clock, sleep and randomness are injected so tests are deterministic. */
export interface RetryOptions { maxRetries: number; baseMs: number; capMs: number; random?: () => number; sleep?: (ms: number) => Promise<void>; isRetryable: (e: unknown) => boolean }
export const fullJitterDelay = (attempt: number, baseMs: number, capMs: number, random: () => number) => Math.floor(random() * Math.min(capMs, baseMs * 2 ** attempt));
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, o: RetryOptions): Promise<{ value: T; attempts: number }> {
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))); const random = o.random ?? Math.random;
  for (let attempt = 0; ; attempt++) {
    try { return { value: await fn(attempt), attempts: attempt + 1 }; }
    catch (e) {
      if (attempt >= o.maxRetries || !o.isRetryable(e)) { (e as { attempts?: number }).attempts = attempt + 1; throw e; }
      await sleep(fullJitterDelay(attempt, o.baseMs, o.capMs, random));
    }
  }
}
