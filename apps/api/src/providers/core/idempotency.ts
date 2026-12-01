import { createHash } from 'node:crypto';

/** Local idempotency ledger (the same key is also sent to the vendor). Scoped by tenant: tenant B can never collide with, replay or see tenant A's key. */
export interface IdemRecord { state: 'IN_FLIGHT' | 'DONE' | 'FAILED'; vendorRef?: string }
export interface IdempotencyStore {
  begin(k: { tenantId: string; family: string; adapterId: string; keyHash: string }): Promise<{ isNew: true } | { isNew: false; record: IdemRecord }>;
  finish(k: { tenantId: string; family: string; adapterId: string; keyHash: string }, state: 'DONE' | 'FAILED', vendorRef?: string): Promise<void>;
}
export const hashKey = (tenantId: string, family: string, adapterId: string, key: string) => createHash('sha256').update([tenantId, family, adapterId, key].join('\u0000')).digest('hex');
/** The key sent to the vendor: derived (never the raw business key), tenant-scoped, stable across retries. */
export const vendorKey = (keyHash: string) => `kx_${keyHash.slice(0, 32)}`;

export class MemoryIdempotency implements IdempotencyStore {
  rows = new Map<string, IdemRecord>();
  private id = (k: { tenantId: string; family: string; adapterId: string; keyHash: string }) => `${k.tenantId}|${k.family}|${k.adapterId}|${k.keyHash}`;
  async begin(k: Parameters<IdempotencyStore['begin']>[0]) {
    const cur = this.rows.get(this.id(k));
    if (cur && cur.state !== 'FAILED') return { isNew: false as const, record: cur };
    this.rows.set(this.id(k), { state: 'IN_FLIGHT' }); return { isNew: true as const };
  }
  async finish(k: Parameters<IdempotencyStore['finish']>[0], state: 'DONE' | 'FAILED', vendorRef?: string) { this.rows.set(this.id(k), { state, vendorRef }); }
}

export interface ReplayStore { firstSeen(k: { family: string; adapterId: string; eventHash: string; tenantId?: string }): Promise<boolean> }
export class MemoryReplay implements ReplayStore {
  seen = new Set<string>();
  async firstSeen(k: Parameters<ReplayStore['firstSeen']>[0]) { const id = `${k.family}|${k.adapterId}|${k.eventHash}`; if (this.seen.has(id)) return false; this.seen.add(id); return true; }
}
