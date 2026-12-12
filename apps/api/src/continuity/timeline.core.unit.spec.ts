import { buildTimeline, nextActionFor, personRef, type RawItem } from './timeline.core';

const at = (d: string) => new Date(`${d}T10:00:00Z`);
const item = (o: Partial<RawItem> & Pick<RawItem, 'id' | 'category' | 'person' | 'groupKey'>): RawItem => ({ version: 1, at: at('2027-01-01'), status: 'RELEASED', sourceType: 'LAB', facilityRef: 'lab-1', ...o });
const ME = personRef('sub_a');
const CHILD = personRef('sub_a', 'dep_1');
const OTHER = personRef('sub_b');

describe('timeline: one chronological view of one person', () => {
  it('never shows another person\'s result, even from the same account or a similar name', () => {
    const raw = [
      item({ id: 'r1', category: 'RESULTS', person: ME, groupKey: 'lab:o1' }),
      item({ id: 'r2', category: 'RESULTS', person: CHILD, groupKey: 'lab:o2', at: at('2027-01-02') }),
      item({ id: 'r3', category: 'RESULTS', person: OTHER, groupKey: 'lab:o3', at: at('2027-01-03') }),
    ];
    expect(buildTimeline(raw, { person: ME }).map((i) => i.id)).toEqual(['r1']);
    expect(buildTimeline(raw, { person: CHILD }).map((i) => i.id)).toEqual(['r2']);
    expect(buildTimeline(raw, { person: 'sub:nobody' })).toEqual([]);
  });

  it('shows the latest version of a corrected result and keeps the earlier one as attributable history', () => {
    const raw = [
      item({ id: 'v1', category: 'RESULTS', person: ME, groupKey: 'lab:o1', version: 1, status: 'SUPERSEDED', at: at('2027-01-01') }),
      item({ id: 'v2', category: 'RESULTS', person: ME, groupKey: 'lab:o1', version: 2, at: at('2027-01-05') }),
    ];
    const [t] = buildTimeline(raw, { person: ME });
    expect(t).toMatchObject({ id: 'v2', version: 2, corrected: true, nextAction: 'READ_CORRECTED_VERSION' });
    expect(t!.history).toEqual([{ id: 'v1', version: 1, at: at('2027-01-01').toISOString(), status: 'SUPERSEDED' }]);
  });

  it('lists newest first by default, oldest first on request, with ties broken by id', () => {
    const raw = [
      item({ id: 'a', category: 'VISITS', person: ME, groupKey: 'v:a', at: at('2027-01-01') }),
      item({ id: 'c', category: 'PRESCRIPTIONS', person: ME, groupKey: 'rx:c', at: at('2027-03-01'), status: 'ACTIVE' }),
      item({ id: 'b', category: 'RECEIPTS', person: ME, groupKey: 'p:b', at: at('2027-02-01') }),
    ];
    expect(buildTimeline(raw, { person: ME }).map((i) => i.id)).toEqual(['c', 'b', 'a']);
    expect(buildTimeline(raw, { person: ME, order: 'ASC' }).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('a category restriction (a delegate scope) hides every other category', () => {
    const raw = [item({ id: 'v', category: 'VISITS', person: ME, groupKey: 'v' }), item({ id: 'r', category: 'RESULTS', person: ME, groupKey: 'r' })];
    expect(buildTimeline(raw, { person: ME, categories: new Set(['VISITS']) }).map((i) => i.id)).toEqual(['v']);
  });

  it('a share exposes only the named items; a newer unnamed version hides the whole source rather than leak the stale one', () => {
    const raw = [
      item({ id: 'v1', category: 'RESULTS', person: ME, groupKey: 'lab:o1', version: 1 }),
      item({ id: 'v2', category: 'RESULTS', person: ME, groupKey: 'lab:o1', version: 2 }),
      item({ id: 'x', category: 'VISITS', person: ME, groupKey: 'v:x' }),
    ];
    expect(buildTimeline(raw, { person: ME, onlyIds: new Set(['v1']) })).toEqual([]);
    expect(buildTimeline(raw, { person: ME, onlyIds: new Set(['v2']) }).map((i) => i.id)).toEqual(['v2']);
  });

  it('every item names its originating facility and a closed next action', () => {
    const [t] = buildTimeline([item({ id: 'p', category: 'PRESCRIPTIONS', person: ME, groupKey: 'rx', status: 'CANCELLED', sourceType: 'CLINIC', facilityRef: 'clinic-9' })], { person: ME });
    expect(t).toMatchObject({ facilityRef: 'clinic-9', sourceType: 'CLINIC', nextAction: 'ASK_PRESCRIBER' });
  });

  it('next actions for the main states', () => {
    expect(nextActionFor('RESULTS', 'WITHDRAWN', false)).toBe('DO_NOT_RELY_ASK_PROVIDER');
    expect(nextActionFor('RESULTS', 'PENDING', false)).toBe('WAIT_FOR_RESULT');
    expect(nextActionFor('DISPENSING', 'PARTIALLY_FULFILLED', false)).toBe('CHECK_REMAINING');
    expect(nextActionFor('VISITS', 'NO_SHOW', false)).toBe('REBOOK');
    expect(nextActionFor('FOLLOW_UPS', 'SCHEDULED', false)).toBe('BOOK_FOLLOW_UP');
    expect(nextActionFor('RECEIPTS', 'CAPTURED', false)).toBe('NONE');
  });
});
