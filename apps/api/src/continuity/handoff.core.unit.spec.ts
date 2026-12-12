import { completionByStep, DEFAULT_HANDOFF_CONFIG, evaluateHandoff, foldEvents, type HandoffEvent, type Stage } from './handoff.core';

const T0 = new Date('2027-03-01T08:00:00Z');
const h = (n: number) => new Date(T0.getTime() + n * 3_600_000);
const ev = (eventId: string, stage: Stage, at: Date, o: Partial<HandoffEvent> = {}): HandoffEvent => ({ eventId, stage, at, ...o });
const cfg = { ...DEFAULT_HANDOFF_CONFIG, required: ['ISSUED', 'SCHEDULED', 'RELEASED', 'DOCTOR_REVIEWED'] as const };
const kinds = (r: ReturnType<typeof evaluateHandoff>) => r.exceptions.map((e) => e.kind).sort();

describe('referral handoff chain', () => {
  it('a complete chain raises nothing', () => {
    const events = [ev('1', 'ISSUED', h(0)), ev('2', 'SCHEDULED', h(2)), ev('3', 'RELEASED', h(30), { version: 1 }), ev('4', 'PATIENT_NOTIFIED', h(31), { version: 1 }), ev('5', 'DOCTOR_REVIEWED', h(40), { version: 1 }), ev('6', 'FOLLOW_UP_DONE', h(200))];
    const r = evaluateHandoff('lab:o1', events, h(300), cfg);
    expect(r.exceptions).toEqual([]);
    expect(r.done).toBe(true);
  });

  it('a message being sent does not prove review: notified but unreviewed past the window is an exception', () => {
    const events = [ev('1', 'ISSUED', h(0)), ev('2', 'SCHEDULED', h(1)), ev('3', 'RELEASED', h(10), { version: 1 }), ev('4', 'PATIENT_NOTIFIED', h(11), { version: 1 })];
    expect(kinds(evaluateHandoff('lab:o1', events, h(11 + 60), cfg))).toEqual([]); // inside the 72 h window
    expect(kinds(evaluateHandoff('lab:o1', events, h(10 + 73), cfg))).toEqual(['UNREVIEWED_RESULT']);
    expect(evaluateHandoff('lab:o1', events, h(10 + 73), cfg).exceptions[0]).toMatchObject({ ownerRole: 'ordering_team', severity: 'HIGH', version: 1 });
  });

  it('an amended result needs a new acknowledgement even though version 1 was reviewed', () => {
    const events = [ev('1', 'ISSUED', h(0)), ev('2', 'SCHEDULED', h(1)), ev('3', 'RELEASED', h(10), { version: 1 }), ev('4', 'DOCTOR_REVIEWED', h(12), { version: 1 }), ev('5', 'RELEASED', h(100), { version: 2 })];
    expect(kinds(evaluateHandoff('lab:o1', events, h(100 + 10), cfg))).toEqual([]);
    const r = evaluateHandoff('lab:o1', events, h(100 + 80), cfg);
    expect(kinds(r)).toEqual(['AMENDED_RESULT_UNACKNOWLEDGED']);
    expect(r.exceptions[0]!.version).toBe(2);
    // reviewing version 2 closes it
    expect(kinds(evaluateHandoff('lab:o1', [...events, ev('6', 'DOCTOR_REVIEWED', h(200), { version: 2 })], h(300), cfg))).toEqual([]);
  });

  it('a duplicated event counts once and out-of-order arrival folds to the highest stage', () => {
    const s = foldEvents([ev('3', 'RELEASED', h(10), { version: 1 }), ev('1', 'ISSUED', h(0)), ev('1', 'ISSUED', h(5)), ev('2', 'SCHEDULED', h(2))]);
    expect(s.stage).toBe('RELEASED');
    expect(s.reached.get('ISSUED')).toEqual(h(0));
  });

  it('a later stage without an earlier one is a missing event, reported only after the grace period', () => {
    const events = [ev('1', 'ISSUED', h(0)), ev('3', 'RELEASED', h(10), { version: 1 }), ev('5', 'DOCTOR_REVIEWED', h(11), { version: 1 })];
    expect(kinds(evaluateHandoff('lab:o1', events, h(12), cfg))).toEqual([]);
    const r = evaluateHandoff('lab:o1', events, h(40), cfg);
    expect(r.exceptions.map((e) => [e.kind, e.stage])).toEqual([['MISSING_EVENT', 'SCHEDULED']]);
  });

  it('a stage the source cannot observe is not reported as missing', () => {
    const events = [ev('1', 'ISSUED', h(0)), ev('2', 'SCHEDULED', h(1)), ev('3', 'RELEASED', h(10), { version: 1 }), ev('5', 'DOCTOR_REVIEWED', h(11), { version: 1 })];
    expect(kinds(evaluateHandoff('img:r1', events, h(500), cfg))).toEqual([]); // ATTENDED and PROCESSED never arrive from this source
  });

  it('an overdue handoff names the team that owns the waiting step', () => {
    const issued = [ev('1', 'ISSUED', h(0))];
    const r = evaluateHandoff('lab:o1', issued, h(80), cfg);
    expect(r.exceptions[0]).toMatchObject({ kind: 'OVERDUE_HANDOFF', ownerRole: 'ordering_team', stage: 'ISSUED' });
    const sched = [ev('1', 'ISSUED', h(0)), ev('2', 'SCHEDULED', h(1))];
    expect(evaluateHandoff('lab:o1', sched, h(1 + 170), cfg).exceptions[0]).toMatchObject({ kind: 'OVERDUE_HANDOFF', ownerRole: 'performing_team', stage: 'SCHEDULED' });
  });

  it('an unavailable partner and a failed notification are exceptions of their own, and a later good notification clears the second', () => {
    const base = [ev('1', 'ISSUED', h(0)), ev('2', 'SCHEDULED', h(1), { partnerUnavailable: true }), ev('3', 'RELEASED', h(2), { version: 1 }), ev('4', 'PATIENT_NOTIFIED', h(3), { version: 1, failed: true }), ev('5', 'DOCTOR_REVIEWED', h(4), { version: 1 })];
    expect(kinds(evaluateHandoff('lab:o1', base, h(10), cfg))).toEqual(['NOTIFICATION_FAILED', 'PARTNER_UNAVAILABLE']);
    const fixed = [...base, ev('6', 'PATIENT_NOTIFIED', h(20), { version: 1 })];
    expect(kinds(evaluateHandoff('lab:o1', fixed, h(30), cfg))).toEqual(['PARTNER_UNAVAILABLE']);
  });

  it('completion per step counts how many chains reached each stage', () => {
    const a = evaluateHandoff('a', [ev('1', 'ISSUED', h(0)), ev('2', 'SCHEDULED', h(1))], h(2), cfg).state;
    const b = evaluateHandoff('b', [ev('1', 'ISSUED', h(0))], h(2), cfg).state;
    const c = completionByStep([a, b]);
    expect(c.ISSUED).toEqual({ reached: 2, of: 2 });
    expect(c.SCHEDULED).toEqual({ reached: 1, of: 2 });
    expect(c.DOCTOR_REVIEWED).toEqual({ reached: 0, of: 2 });
  });
});
