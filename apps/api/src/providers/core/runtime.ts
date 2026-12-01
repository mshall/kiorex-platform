import { ProviderError } from '../../common/providers/http';
import type { AuditSink } from './audit';
import { CircuitBreaker, type BreakerOptions } from './breaker';
import { hashKey, vendorKey, type IdempotencyStore } from './idempotency';
import { withRetry } from './retry';
import { ProviderCallError, type AdapterMeta, type Environment, type Mode, type Provenance, type Stamped, type TenantCtx } from './types';

export interface RuntimeDeps { audit: AuditSink; idem: IdempotencyStore; now?: () => number; random?: () => number; sleep?: (ms: number) => Promise<void>; maxRetries?: number; baseMs?: number; capMs?: number; breaker?: Omit<BreakerOptions, 'now'> }

/** Anything an adapter throws becomes a ProviderCallError (the shared ProviderError of the legacy layer is accepted too). Unknown errors are treated as transient network failures. */
export function normalizeError(e: unknown): ProviderCallError {
  if (e instanceof ProviderCallError) return e;
  if (e instanceof ProviderError) return new ProviderCallError(e.code, e.retryable, e.status, e.attempts, e.vendorCode);
  return new ProviderCallError('NETWORK', true);
}
export const provenanceOf = (meta: AdapterMeta, mode: Mode): Provenance => (meta.kind === 'fixture' || mode === 'simulated' ? 'SIMULATED' : mode === 'sandbox' ? 'SANDBOX' : 'LIVE');

/** NEVER-SIMULATE-SUCCESS: a caller that wants to report "done for real" (a patient message, a payment, a verification shown as verified) must pass the result through this. Throws for anything but LIVE. */
export function assertLive<T>(r: Stamped<T>): Stamped<T> {
  if (r.provenance !== 'LIVE') throw new ProviderCallError('FIXTURE_ADAPTER_IN_LIVE');
  return r;
}

/**
 * The one place an outbound call is made: guards (a fixture adapter can never run as live, a sandbox adapter never in prod), tenant-scoped idempotency (the same derived key goes to the vendor on every
 * attempt), circuit breaker, full-jitter retries, an audit row (ids and codes only) and provenance stamping.
 */
export class ProviderRuntime {
  private breakers = new Map<string, CircuitBreaker>();
  constructor(private readonly d: RuntimeDeps) {}
  breaker(meta: AdapterMeta, environment: Environment) {
    const k = `${environment}|${meta.family}|${meta.id}`; let b = this.breakers.get(k);
    if (!b) { b = new CircuitBreaker(k, { threshold: this.d.breaker?.threshold ?? 5, cooldownMs: this.d.breaker?.cooldownMs ?? 30_000, now: this.d.now }); this.breakers.set(k, b); }
    return b;
  }
  breakerStates() { return Object.fromEntries([...this.breakers].map(([k, b]) => [k, b.snapshot()])); }

  async invoke<T>(a: { meta: AdapterMeta; mode: Mode; environment: Environment; ctx: TenantCtx; operation: string; idempotencyKey?: string; /** read-only operations (lookups, health) skip the idempotency ledger; they are still guarded, retried, breaker-protected and audited */ readOnly?: boolean; vendorRefOf?: (v: T) => string | undefined }, fn: (vendorIdempotencyKey: string) => Promise<T>): Promise<Stamped<T>> {
    const { meta, mode, ctx } = a; const provenance = provenanceOf(meta, mode); const t0 = (this.d.now ?? Date.now)();
    const keyHash = hashKey(ctx.tenantId, meta.family, meta.id, a.idempotencyKey ?? `ro:${a.operation}`);
    const base = { direction: 'OUTBOUND' as const, family: meta.family, adapterId: meta.id, mode, provenance, operation: a.operation, tenantId: ctx.tenantId, idempotencyKey: keyHash.slice(0, 16), correlationId: ctx.correlationId };
    const deny = async (code: ProviderCallError['code']) => { await this.d.audit.record({ ...base, outcome: 'REJECTED', errorCode: code, attempts: 0 }); throw new ProviderCallError(code); };
    if (meta.kind === 'fixture' && mode === 'live') return deny('FIXTURE_ADAPTER_IN_LIVE');
    if (meta.kind === 'vendor' && mode === 'simulated') return deny('NOT_CONFIGURED');
    if (mode === 'sandbox' && a.environment === 'prod') return deny('SANDBOX_ADAPTER_IN_PROD');
    if (mode === 'live' && a.environment !== 'prod') return deny('REJECTED');
    if (!a.readOnly && !a.idempotencyKey) return deny('INVALID_REQUEST');

    const k = { tenantId: ctx.tenantId, family: meta.family, adapterId: meta.id, keyHash };
    const begun = a.readOnly ? { isNew: true as const } : await this.d.idem.begin(k);
    if (!begun.isNew) { await this.d.audit.record({ ...base, outcome: 'DUPLICATE', errorCode: 'DUPLICATE_REQUEST', attempts: 0, vendorRef: begun.record.vendorRef }); throw new ProviderCallError('DUPLICATE_REQUEST', false, undefined, 0, begun.record.vendorRef); }
    try {
      const out = await this.breaker(meta, a.environment).exec(() => withRetry(() => fn(vendorKey(keyHash)), { maxRetries: this.d.maxRetries ?? 2, baseMs: this.d.baseMs ?? 200, capMs: this.d.capMs ?? 4000, random: this.d.random, sleep: this.d.sleep, isRetryable: (e) => normalizeError(e).retryable }));
      const ref = a.vendorRefOf?.(out.value);
      if (!a.readOnly) await this.d.idem.finish(k, 'DONE', ref);
      await this.d.audit.record({ ...base, outcome: 'OK', attempts: out.attempts, durationMs: (this.d.now ?? Date.now)() - t0, vendorRef: ref });
      return { value: out.value, provenance, adapterId: meta.id, family: meta.family, mode, fidelity: meta.fidelity, attempts: out.attempts, realProviderVerified: false };
    } catch (e) {
      const err = normalizeError(e);
      if (!a.readOnly) await this.d.idem.finish(k, 'FAILED');
      await this.d.audit.record({ ...base, outcome: err.code === 'CIRCUIT_OPEN' ? 'CIRCUIT_OPEN' : 'ERROR', errorCode: err.code, httpStatus: err.status, attempts: err.attempts, durationMs: (this.d.now ?? Date.now)() - t0 });
      throw err;
    }
  }
}
