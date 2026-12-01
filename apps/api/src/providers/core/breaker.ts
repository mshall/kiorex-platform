import { ProviderCallError } from './types';

/** Circuit breaker per adapter and environment. CLOSED -> OPEN after `threshold` consecutive TRANSIENT failures; after `cooldownMs` ONE probe is let through (HALF_OPEN). A vendor rejection (4xx) is not an outage. */
export type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
export interface BreakerOptions { threshold: number; cooldownMs: number; now?: () => number }
export class CircuitBreaker {
  private failures = 0; private openedAt = 0; private state: BreakerState = 'CLOSED'; private probing = false;
  constructor(public readonly name: string, private readonly o: BreakerOptions) {}
  private now() { return (this.o.now ?? Date.now)(); }
  snapshot() { return { state: this.state, consecutiveFailures: this.failures, openedAt: this.openedAt ? new Date(this.openedAt).toISOString() : null }; }
  reset() { this.failures = 0; this.openedAt = 0; this.state = 'CLOSED'; this.probing = false; }
  async exec<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      const waited = this.now() - this.openedAt;
      if (waited < this.o.cooldownMs) throw new ProviderCallError('CIRCUIT_OPEN', false);
      this.state = 'HALF_OPEN'; this.probing = false;
    }
    if (this.state === 'HALF_OPEN') { if (this.probing) throw new ProviderCallError('CIRCUIT_OPEN', false); this.probing = true; }
    try { const r = await fn(); this.failures = 0; this.state = 'CLOSED'; this.probing = false; return r; }
    catch (e) {
      this.probing = false;
      const transient = e instanceof ProviderCallError ? e.retryable : true;
      if (transient) { this.failures += 1; if (this.state === 'HALF_OPEN' || this.failures >= this.o.threshold) { this.state = 'OPEN'; this.openedAt = this.now(); } }
      else if (this.state === 'HALF_OPEN') this.state = 'CLOSED';
      throw e;
    }
  }
}
