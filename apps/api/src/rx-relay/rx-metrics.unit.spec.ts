import { percentile, rate, shapeMetrics, toPrometheus, PARKED_STALE_MS } from './rx-metrics.core';
import { choiceDedupeKey, choiceEventId, choiceKindOf, pharmacyChosenData, safePharmacyName, patientNoticesEnabled, clinicNoticesEnabled } from './rx-notices';

describe('relay metrics (pure)', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  const base = { now, windowHours: 24, groups: [{ type: 'PrescriptionIssued', status: 'SENT', n: 8 }, { type: 'PrescriptionIssued', status: 'PARKED', n: 2 }, { type: 'PrescriptionCancelled', status: 'DEAD', n: 1 }], windowGroups: [{ status: 'SENT', n: 8 }, { status: 'PARKED', n: 2 }, { status: 'DEAD', n: 1 }, { status: 'SKIPPED', n: 1 }], lag: { count: 8, p50Ms: 600, p95Ms: 1500, maxMs: 2000 }, retrying: 3, oldestParkedAt: new Date(now.getTime() - 2 * PARKED_STALE_MS), oldestPendingAt: null, pharmacies: [{ registrationId: 'reg_a', delivered: 8, failed: 0, dead: 1, p95LagMs: 1500 }], lagAlertMs: 120_000 };
  it('percentile (nearest rank) and rate', () => { expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3); expect(percentile([5, 1, 3, 2, 4], 95)).toBe(5); expect(percentile([], 50)).toBeNull(); expect(rate(1, 3)).toBe(0.3333); expect(rate(1, 0)).toBeNull(); });
  it('shapes the funnel: skipped and parked are not "routed"; delivery rate is delivered over routed; alerts', () => {
    const m = shapeMetrics(base);
    expect(m.window).toEqual({ received: 12, routed: 9, parked: 2, delivered: 8, failedOrDead: 1, deliveryRate: 0.8889 });
    expect(m.byTypeStatus.PrescriptionSuperseded.SENT).toBe(0); expect(m.byTypeStatus.PrescriptionIssued.SENT).toBe(8);
    expect(m.alerts).toEqual({ lag: false, dead: true, parkedStale: true });
    expect(shapeMetrics({ ...base, oldestPendingAt: new Date(now.getTime() - 300_000) }).alerts.lag).toBe(true);
  });
  it('prometheus: fixed names, numbers only, label values sanitised, null values omitted', () => {
    const t = toPrometheus(shapeMetrics({ ...base, pharmacies: [{ registrationId: 'reg a"}\n', delivered: 1, failed: 0, dead: 0, p95LagMs: null }], lag: { count: 0, p50Ms: null, p95Ms: null, maxMs: null } }));
    expect(t).toMatch(/kx_erx_relay_rows\{type="PrescriptionIssued",status="SENT"\} 8/);
    expect(t).not.toMatch(/delivery_lag_ms\{q="p95"\}/);
    expect(t).toMatch(/registration="reg_a___"/);
    expect(t.split('\n').every((l) => l === '' || l.startsWith('#') || /^[a-z_]+(\{[^}]*\})? -?\d/.test(l))).toBe(true);
  });
});

describe('eRx notices (pure)', () => {
  it('flags are off by default', () => { expect(patientNoticesEnabled({})).toBe(false); expect(clinicNoticesEnabled({})).toBe(false); expect(patientNoticesEnabled({ ERX_PATIENT_NOTICES: 'on' })).toBe(true); });
  it('pharmacy name: business name only, single line, bounded, too short refused', () => { expect(safePharmacyName(' Al  Nour\nPharmacy ')).toBe('Al Nour Pharmacy'); expect(safePharmacyName('x')).toBeNull(); expect(safePharmacyName(null)).toBeNull(); expect(safePharmacyName('a'.repeat(300))!.length).toBe(120); });
  it('kinds, dedupe key and event id are deterministic; the event data holds ids and a closed kind only', () => {
    expect(choiceKindOf(true, false)).toBe('CHOSEN'); expect(choiceKindOf(true, true)).toBe('CHANGED');
    expect(choiceDedupeKey('r', 'reg', 'ph', 'CHOSEN')).toBe('RX_CHOICE:r:reg:ph:CHOSEN');
    expect(choiceEventId('r', 'reg', 'ph', 'CHOSEN')).toBe(choiceEventId('r', 'reg', 'ph', 'CHOSEN')); expect(choiceEventId('r', 'reg', 'ph', 'CHOSEN')).not.toBe(choiceEventId('r', 'reg', 'ph', 'CHANGED'));
    const d = pharmacyChosenData({ clinicId: 'c', encounterId: 'e', kind: 'CHANGED', pharmacyRef: 'p', pharmacyName: 'N N', now: new Date('2026-11-30T00:00:00Z') });
    expect(Object.keys(d).sort()).toEqual(['aggregateId', 'aggregateType', 'choiceKind', 'chosenAt', 'clinicId', 'encounterId', 'pharmacyName', 'pharmacyRef', 'prescriptionId']);
  });
});
