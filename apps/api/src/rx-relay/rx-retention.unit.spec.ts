import { cutoffs, DEFAULT_CHOICE_KEEP_DAYS, retentionPolicy } from './rx-retention.core';

describe('rx relay retention policy', () => {
  it('defaults: keep forever (no hard delete), 10 year floor, payload window 14 days', () => {
    expect(retentionPolicy({})).toEqual({ choiceKeepDays: DEFAULT_CHOICE_KEEP_DAYS, years: 10, hardDelete: false, yearsRaisedToFloor: false });
  });
  it('the floor is a minimum: fewer than 10 years is raised, more is honoured', () => {
    expect(retentionPolicy({ RX_RELAY_RETENTION_YEARS: '3' })).toMatchObject({ years: 10, yearsRaisedToFloor: true });
    expect(retentionPolicy({ RX_RELAY_RETENTION_YEARS: '0' })).toMatchObject({ years: 10, yearsRaisedToFloor: true });
    expect(retentionPolicy({ RX_RELAY_RETENTION_YEARS: '15' })).toMatchObject({ years: 15, yearsRaisedToFloor: false });
    expect(retentionPolicy({ RX_RELAY_RETENTION_YEARS: 'abc' })).toMatchObject({ years: 10 });
  });
  it('hard delete only for the exact value true', () => {
    for (const v of ['TRUE', '1', 'yes', '', 'false', undefined]) expect(retentionPolicy({ RX_RELAY_HARD_DELETE: v }).hardDelete).toBe(false);
    expect(retentionPolicy({ RX_RELAY_HARD_DELETE: 'true' }).hardDelete).toBe(true);
  });
  it('payload window is at least one day', () => {
    expect(retentionPolicy({ RX_RELAY_CHOICE_KEEP_DAYS: '0' }).choiceKeepDays).toBe(1);
    expect(retentionPolicy({ RX_RELAY_CHOICE_KEEP_DAYS: '30' }).choiceKeepDays).toBe(30);
  });
  it('cutoffs', () => {
    const c = cutoffs(new Date('2026-11-30T00:00:00Z'), retentionPolicy({}));
    expect(c.payloadBefore.toISOString()).toBe('2026-11-16T00:00:00.000Z');
    expect(c.deleteBefore.toISOString()).toBe('2016-11-30T00:00:00.000Z');
  });
});
