/**
 * PROVIDER-ADAPTERS core contracts. Every external-provider family is a typed port (an interface in families/<family>/port.ts) with one adapter per vendor class plus a deterministic
 * fixture adapter. Honesty rules enforced by the types:
 *  - every adapter is FIXTURE_TESTED and `verifiedAgainstRealProvider` is the literal `false`;
 *  - a result always carries its provenance; only a vendor adapter running in `live` mode yields LIVE, a fixture adapter can only ever yield SIMULATED (see runtime.ts).
 */
export type Mode = 'simulated' | 'sandbox' | 'live';
export type Provenance = 'SIMULATED' | 'SANDBOX' | 'LIVE';
export type Fidelity = 'FIXTURE_TESTED';
export type Environment = 'dev' | 'test' | 'staging' | 'prod';

export interface AdapterMeta {
  family: string;
  id: string;
  label: string;
  /** `fixture` = deterministic stand-in (never reaches a vendor); `vendor` = real-shaped adapter for a named vendor class. */
  kind: 'fixture' | 'vendor';
  fidelity: Fidelity;
  verifiedAgainstRealProvider: false;
  /** What the adapter was built from (vendor documentation or standard), in words. */
  basis: string;
}

export interface TenantCtx { tenantId: string; correlationId?: string; actor?: string }
/** Every outbound input carries the caller's business idempotency key (stable across caller retries). */
export interface Idem { idempotencyKey: string }
export interface HealthResult { ok: boolean; code?: string }
/** Every port can be health-checked with a cheap call that has no side effect at the vendor (or a configuration check where the vendor offers none). */
export interface ProviderPort { health(): Promise<HealthResult> }

export interface Stamped<T> { value: T; provenance: Provenance; adapterId: string; family: string; mode: Mode; fidelity: Fidelity; attempts: number; realProviderVerified: false }

export type ErrorCode = 'TIMEOUT' | 'NETWORK' | 'RATE_LIMITED' | 'UNAUTHORIZED' | 'REJECTED' | 'INVALID_REQUEST' | 'PROVIDER_UNAVAILABLE' | 'BAD_RESPONSE'
  | 'CIRCUIT_OPEN' | 'DUPLICATE_REQUEST' | 'FIXTURE_ADAPTER_IN_LIVE' | 'SANDBOX_ADAPTER_IN_PROD' | 'NOT_CONFIGURED' | 'FLAG_OFF' | 'BAD_SIGNATURE' | 'REPLAY' | 'SECRET_UNRESOLVED';

export class ProviderCallError extends Error {
  constructor(public readonly code: ErrorCode, public readonly retryable = false, public readonly status?: number, public readonly attempts = 1, public readonly vendorRef?: string) { super(`PROVIDER_${code}${status ? `_${status}` : ''}`); this.name = 'ProviderCallError'; }
}
