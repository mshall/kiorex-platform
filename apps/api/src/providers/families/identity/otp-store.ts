/** Ledger of Kiorex-generated one-time codes: HASHES only (peppered), expiry, attempt counter. */
export interface OtpRecord { phoneHash: string; codeHash: string; attempts: number; state: 'PENDING' | 'APPROVED' | 'EXPIRED' | 'LOCKED'; expiresAt: number }
export interface OtpStore { create(tenantId: string, refHash: string, r: OtpRecord): Promise<void>; get(tenantId: string, refHash: string): Promise<OtpRecord | null>; update(tenantId: string, refHash: string, p: Partial<OtpRecord>): Promise<void> }
export class MemoryOtpStore implements OtpStore {
  rows = new Map<string, OtpRecord>(); private k = (t: string, r: string) => `${t}|${r}`;
  async create(t: string, r: string, v: OtpRecord) { this.rows.set(this.k(t, r), { ...v }); }
  async get(t: string, r: string) { const v = this.rows.get(this.k(t, r)); return v ? { ...v } : null; }
  async update(t: string, r: string, p: Partial<OtpRecord>) { const v = this.rows.get(this.k(t, r)); if (v) this.rows.set(this.k(t, r), { ...v, ...p }); }
}
