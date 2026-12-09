import { allocationDelta, splitByWeight } from './surgical-care.ledger';
import { WORKSPACE_LABELS, WORKSPACE_STATES } from './surgical-care.i18n';

describe('surgical ledger allocation', () => {
  it('always sums exactly and a full reversal returns every provider to zero', () => {
    const w = { a: 1, b: 1, c: 1 };
    expect(Object.values(splitByWeight(w, 100)).reduce((x, y) => x + y, 0)).toBe(100);
    const paid = allocationDelta(w, 0, 100), part = allocationDelta(w, 100, -33), rest = allocationDelta(w, 67, -67);
    for (const k of Object.keys(w)) expect(paid[k] + part[k] + rest[k]).toBe(0);
  });
  it('never invents a recipient when the quotation has none', () => {
    expect(splitByWeight({}, 50)).toEqual({ UNALLOCATED: 50 });
  });
});

describe('surgical workspace labels', () => {
  it('Arabic and English carry the same keys, and Arabic is Arabic', () => {
    expect(Object.keys(WORKSPACE_LABELS.ar).sort()).toEqual(Object.keys(WORKSPACE_LABELS.en).sort());
    expect(Object.keys(WORKSPACE_STATES.ar)).toEqual(Object.keys(WORKSPACE_STATES.en));
    for (const v of Object.values(WORKSPACE_STATES.ar)) expect(v).toMatch(/[\u0600-\u06FF]/);
    for (const v of Object.values(WORKSPACE_LABELS.ar)) expect(v).toMatch(/[؀-ۿ]/);
  });
});
