import type { Mode, Provenance } from './types';

/** One audit row per outbound call and per inbound event. IDS AND CODES ONLY: the sanitiser refuses anything that could carry PHI, a secret or a URL. */
export interface AuditEvent {
  direction: 'OUTBOUND' | 'INBOUND'; family: string; adapterId: string; mode: Mode; provenance: Provenance; operation: string; tenantId: string;
  outcome: 'OK' | 'ERROR' | 'DUPLICATE' | 'CIRCUIT_OPEN' | 'BAD_SIGNATURE' | 'REPLAY' | 'REJECTED';
  errorCode?: string; httpStatus?: number; attempts?: number; durationMs?: number; idempotencyKey?: string; correlationId?: string; vendorRef?: string;
}
export interface AuditSink { record(e: AuditEvent): Promise<void> }

const SAFE = /^[A-Za-z0-9_.:-]{1,80}$/;
/** Free text never enters an audit row: every string field must be a short token; anything else is replaced by `[unsafe]`. Numbers are clamped. */
export function sanitizeAudit(e: AuditEvent): AuditEvent {
  const s = (v: string | undefined) => (v === undefined ? undefined : SAFE.test(v) && !v.includes('@') ? v : '[unsafe]');
  const n = (v: number | undefined, max: number) => (v === undefined || !Number.isFinite(v) ? undefined : Math.max(0, Math.min(max, Math.trunc(v))));
  return { ...e, family: s(e.family)!, adapterId: s(e.adapterId)!, operation: s(e.operation)!, tenantId: s(e.tenantId)!, errorCode: s(e.errorCode), idempotencyKey: s(e.idempotencyKey), correlationId: s(e.correlationId), vendorRef: s(e.vendorRef), httpStatus: n(e.httpStatus, 999), attempts: n(e.attempts, 100), durationMs: n(e.durationMs, 3_600_000) };
}
export class MemoryAudit implements AuditSink { rows: AuditEvent[] = []; async record(e: AuditEvent) { this.rows.push(sanitizeAudit(e)); } }
