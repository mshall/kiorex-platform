/**
 * eRx relay metrics (backlog P6-4 first step, 30 Nov 2026). Pure shaping of aggregate numbers into the metrics ops reads and a Prometheus text rendering.
 * Only counts, durations and opaque registration ids: no payload, no patient, no prescription id, no clinic id. The numbers come from `RxRelayMetricsService`.
 */
export const RELAY_TYPES = ['PrescriptionIssued', 'PrescriptionCancelled', 'PrescriptionSuperseded'] as const;
export const RELAY_STATUSES = ['PARKED', 'PENDING', 'SENDING', 'FAILED', 'SENT', 'DEAD', 'SKIPPED'] as const;

export interface LagStats { count: number; p50Ms: number | null; p95Ms: number | null; maxMs: number | null }
export interface RelayMetrics {
  generatedAt: string;
  windowHours: number;
  /** Rows by type and status, all time (the queue as it is). */
  byTypeStatus: Record<string, Record<string, number>>;
  /** Rows received inside the window by status (the funnel of the window). */
  window: { received: number; routed: number; parked: number; delivered: number; failedOrDead: number; deliveryRate: number | null };
  /** receivedAt to sentAt for rows delivered inside the window. */
  deliveryLag: LagStats;
  retrying: number;
  oldestParkedAgeMs: number | null;
  oldestPendingAgeMs: number | null;
  perPharmacy: { registrationId: string; delivered: number; failed: number; dead: number; p95LagMs: number | null }[];
  alerts: { lag: boolean; dead: boolean; parkedStale: boolean };
}

export const PARKED_STALE_MS = 24 * 3_600_000;
export const rate = (n: number, d: number): number | null => (d > 0 ? Math.round((n / d) * 10_000) / 10_000 : null);

/** Nearest-rank percentile over a list (the SQL percentile_cont gives the same shape; this is for tests and small lists). */
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))]!;
}

export function shapeMetrics(i: {
  now: Date; windowHours: number;
  groups: { type: string; status: string; n: number }[];
  windowGroups: { status: string; n: number }[];
  lag: LagStats;
  retrying: number; oldestParkedAt: Date | null; oldestPendingAt: Date | null;
  pharmacies: { registrationId: string; delivered: number; failed: number; dead: number; p95LagMs: number | null }[];
  lagAlertMs: number;
}): RelayMetrics {
  const byTypeStatus: Record<string, Record<string, number>> = {};
  for (const t of RELAY_TYPES) byTypeStatus[t] = Object.fromEntries(RELAY_STATUSES.map((s) => [s, 0]));
  for (const g of i.groups) { (byTypeStatus[g.type] ??= Object.fromEntries(RELAY_STATUSES.map((s) => [s, 0])))[g.status] = g.n; }
  const w = (s: string) => i.windowGroups.find((g) => g.status === s)?.n ?? 0;
  const received = i.windowGroups.reduce((a, g) => a + g.n, 0);
  const parked = w('PARKED'); const delivered = w('SENT'); const failedOrDead = w('FAILED') + w('DEAD');
  const age = (d: Date | null) => (d ? Math.max(0, i.now.getTime() - d.getTime()) : null);
  const oldestPendingAgeMs = age(i.oldestPendingAt); const oldestParkedAgeMs = age(i.oldestParkedAt);
  const dead = Object.values(byTypeStatus).reduce((a, r) => a + (r.DEAD ?? 0), 0);
  return {
    generatedAt: i.now.toISOString(), windowHours: i.windowHours, byTypeStatus,
    window: { received, routed: received - parked - w('SKIPPED'), parked, delivered, failedOrDead, deliveryRate: rate(delivered, received - parked - w('SKIPPED')) },
    deliveryLag: i.lag, retrying: i.retrying, oldestParkedAgeMs, oldestPendingAgeMs, perPharmacy: i.pharmacies,
    alerts: { lag: (oldestPendingAgeMs ?? 0) > i.lagAlertMs, dead: dead > 0, parkedStale: (oldestParkedAgeMs ?? 0) > PARKED_STALE_MS },
  };
}

/** Prometheus exposition text. Metric and label names are fixed; values are numbers; the only label values are closed type and status names and opaque registration ids. */
export function toPrometheus(m: RelayMetrics): string {
  const out: string[] = [];
  const g = (name: string, help: string, rows: { labels?: Record<string, string>; v: number | null }[]) => {
    out.push(`# HELP ${name} ${help}`, `# TYPE ${name} gauge`);
    for (const r of rows) if (r.v !== null) out.push(`${name}${r.labels ? `{${Object.entries(r.labels).map(([k, v]) => `${k}="${v.replace(/[^A-Za-z0-9_.:-]/g, '_')}"`).join(',')}}` : ''} ${r.v}`);
  };
  g('kx_erx_relay_rows', 'eRx relay rows by event type and status', Object.entries(m.byTypeStatus).flatMap(([type, r]) => Object.entries(r).map(([status, v]) => ({ labels: { type, status }, v }))));
  g('kx_erx_relay_window_received', 'rows received in the window', [{ v: m.window.received }]);
  g('kx_erx_relay_window_delivered', 'rows delivered in the window', [{ v: m.window.delivered }]);
  g('kx_erx_relay_window_delivery_rate', 'delivered / routed in the window', [{ v: m.window.deliveryRate }]);
  g('kx_erx_relay_delivery_lag_ms', 'receive to delivery lag in the window', [{ labels: { q: 'p50' }, v: m.deliveryLag.p50Ms }, { labels: { q: 'p95' }, v: m.deliveryLag.p95Ms }, { labels: { q: 'max' }, v: m.deliveryLag.maxMs }]);
  g('kx_erx_relay_retrying', 'rows that failed at least once and are not delivered', [{ v: m.retrying }]);
  g('kx_erx_relay_oldest_pending_age_ms', 'age of the oldest undelivered row', [{ v: m.oldestPendingAgeMs }]);
  g('kx_erx_relay_oldest_parked_age_ms', 'age of the oldest parked row', [{ v: m.oldestParkedAgeMs }]);
  g('kx_erx_relay_alert', '1 when an alert condition holds', Object.entries(m.alerts).map(([k, v]) => ({ labels: { alert: k }, v: v ? 1 : 0 })));
  g('kx_erx_relay_pharmacy_delivered', 'delivered rows per pharmacy registration in the window', m.perPharmacy.map((p) => ({ labels: { registration: p.registrationId }, v: p.delivered })));
  g('kx_erx_relay_pharmacy_dead', 'dead rows per pharmacy registration in the window', m.perPharmacy.map((p) => ({ labels: { registration: p.registrationId }, v: p.dead })));
  return out.join('\n') + '\n';
}
