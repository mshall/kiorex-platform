import { MemoryAudit } from '../core/audit';
import { MemoryIdempotency } from '../core/idempotency';
import { ProviderRuntime } from '../core/runtime';
import type { AdapterDef, BuildCtx, FamilyDef } from '../core/family';
import { FixtureTransport, type Exchange } from './fixture-transport';
import type { Mode, ProviderPort, TenantCtx } from '../core/types';
import type { Http2Request } from '../../common/providers/vendors/apns';
import type { StreamTransport } from '../core/transport';

export const fakeRuntime = (o: { threshold?: number } = {}) => {
  const audit = new MemoryAudit(); const idem = new MemoryIdempotency(); const sleeps: number[] = [];
  const runtime = new ProviderRuntime({ audit, idem, sleep: async (ms) => { sleeps.push(ms); }, random: () => 0.5, maxRetries: 2, breaker: { threshold: o.threshold ?? 5, cooldownMs: 1000 } });
  return { audit, idem, runtime, sleeps };
};
export const T1: TenantCtx = { tenantId: 'tenant-a', correlationId: 'corr-1' };
export const T2: TenantCtx = { tenantId: 'tenant-b' };
export const noStream: StreamTransport = async () => { throw new Error('no stream expected'); };
/** Builds a vendor adapter of a family against recorded exchanges. */
export function build<P extends ProviderPort>(def: AdapterDef<P>, values: Record<string, string>, ex: Exchange[], mode: Mode = 'sandbox', stream: StreamTransport = noStream, http2?: Http2Request, extra: BuildCtx['extra'] = {}) {
  const ft = new FixtureTransport(ex); const c: BuildCtx = { mode, environment: mode === 'live' ? 'prod' : 'staging', values, transport: ft.transport, stream, http2: http2 ?? (async () => { throw new Error('no http2 expected'); }), now: () => 1_700_000_000_000, extra };
  return { adapter: def.build(c), ft };
}
/** Runs one operation through the runtime like the service does. */
export async function run<P extends ProviderPort, R>(rt: ReturnType<typeof fakeRuntime>, fam: FamilyDef<P>, def: AdapterDef<P>, adapter: P, mode: Mode, ctx: TenantCtx, op: string, input: { idempotencyKey?: string }, call: () => Promise<R>) {
  return rt.runtime.invoke({ meta: def.meta, mode, environment: mode === 'live' ? 'prod' : 'staging', ctx, operation: op, idempotencyKey: input.idempotencyKey, readOnly: fam.readOnly.includes(op) }, call);
}
