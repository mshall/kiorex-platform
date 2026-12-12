import { assertCanApprove, buildPause, buildResume, buildRollback, inForce, upcoming, validateDraft, widens, type PolicyVersion } from './availability.policy';

const NOW = new Date('2026-12-12T10:00:00Z');
const v = (n: number, o: Partial<PolicyVersion> = {}): PolicyVersion => ({ id: `v${n}`, scopeId: 'EG', version: n, mode: 'PUBLIC_PRELAUNCH', paused: false, status: 'APPROVED', effectiveFrom: null, note: 'seed note', rollbackOf: null, emergency: false, createdBy: 'a', approvedBy: 'b', createdAt: NOW, ...o });

describe('availability policy versions', () => {
  it('the highest approved version whose date has passed is in force; drafts and future versions are not', () => {
    const h = [v(1), v(2, { mode: 'LIVE', effectiveFrom: new Date('2026-12-20T00:00:00Z') }), v(3, { mode: 'LIVE', status: 'DRAFT' })];
    expect(inForce(h, NOW)?.version).toBe(1);
    expect(upcoming(h, NOW)?.version).toBe(2);
    expect(inForce(h, new Date('2026-12-21T00:00:00Z'))?.version).toBe(2);
    expect(inForce([], NOW)).toBeNull();
  });
  it('validates a draft: mode, reason, no past date', () => {
    expect(() => validateDraft({ mode: 'NOPE', note: 'reason ok' }, NOW)).toThrow(/mode/);
    expect(() => validateDraft({ mode: 'LIVE', note: 'x' }, NOW)).toThrow(/reason/);
    expect(() => validateDraft({ mode: 'LIVE', note: 'reason ok', effectiveFrom: new Date('2026-01-01') }, NOW)).toThrow(/past/);
    expect(() => validateDraft({ mode: 'LIVE', note: 'reason ok', effectiveFrom: new Date('2026-12-20') }, NOW)).not.toThrow();
  });
  it('the author cannot approve their own draft', () => {
    const d = v(2, { status: 'DRAFT', createdBy: 'a', approvedBy: null });
    expect(() => assertCanApprove(d, 'a')).toThrow(/different/);
    expect(() => assertCanApprove(d, 'b')).not.toThrow();
    expect(() => assertCanApprove(v(1), 'b')).toThrow(/APPROVED/);
  });
  it('widening is recognised', () => {
    expect(widens(v(1), { mode: 'LIVE', paused: false })).toBe(true);
    expect(widens(v(1, { mode: 'LIVE' }), { mode: 'PUBLIC_PRELAUNCH', paused: false })).toBe(false);
    expect(widens(v(1, { mode: 'LIVE', paused: true }), { mode: 'LIVE', paused: false })).toBe(true);
    expect(widens(v(1, { mode: 'LIVE' }), { mode: 'LIVE', paused: true })).toBe(false);
  });
  it('emergency pause is immediate and single-admin; resume is a draft a second person must approve', () => {
    const live = v(2, { mode: 'LIVE' });
    const p = buildPause(live, 'a', 'provider incident');
    expect(p).toMatchObject({ paused: true, status: 'APPROVED', emergency: true, mode: 'LIVE', approvedBy: 'a' });
    expect(buildPause(null, 'a', 'provider incident', 'LIVE').mode).toBe('LIVE'); // no policy yet: the pause keeps the mode the market implies
    const r = buildResume(v(3, { mode: 'LIVE', paused: true }), 'incident closed');
    expect(r).toMatchObject({ paused: false, status: 'DRAFT', approvedBy: null });
    expect(() => buildResume(live, 'x y z w v')).toThrow(/not paused/i);
  });
  it('rollback to a narrower state applies at once; rollback to a wider one waits for approval; history is untouched', () => {
    const h = [v(1), v(2, { mode: 'LIVE' }), v(3, { mode: 'PUBLIC_PRELAUNCH', rollbackOf: 'v1' })];
    const narrow = buildRollback(h, v(2, { mode: 'LIVE' }), 1, 'c', 'bad launch');
    expect(narrow).toMatchObject({ mode: 'PUBLIC_PRELAUNCH', status: 'APPROVED', rollbackOf: 'v1', approvedBy: 'c' });
    const wide = buildRollback(h, v(3), 2, 'c', 'restore live');
    expect(wide).toMatchObject({ mode: 'LIVE', status: 'DRAFT', approvedBy: null });
    expect(() => buildRollback(h, null, 9, 'c', 'missing one')).toThrow(/No version/);
    expect(() => buildRollback([v(1, { status: 'DRAFT' })], null, 1, 'c', 'a draft one')).toThrow(/approved/);
  });
});
