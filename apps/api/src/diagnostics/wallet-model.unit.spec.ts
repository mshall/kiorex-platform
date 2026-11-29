import { analyteKeyOf, buildTrends, resultsFromEvent, type WalletResult } from './wallet-model';
import { toCanonical, unitInfo } from './ucum';

const lab = { labId: 'lab_1', name: 'Synthetic Lab' };
const ev = (items: any[], o: any = {}) => ({ reportId: 'rep_1', reportVersion: 1, performingLab: lab, collectedAt: '2027-01-01T08:00:00Z', items, ...o });
const glu = (value: number, unit: string, o: any = {}) => ({ loincNum: '2345-7', analyteName: 'Glucose', valueType: 'NUMERIC', value, unit, method: 'Hexokinase', ...o });

describe('UCUM unit families', () => {
  it('converts only inside one dimension and keeps originals untouched', () => {
    expect(toCanonical(90, 'mg/dL')).toMatchObject({ unit: 'g/L', family: 'MASS_CONC' });
    expect(toCanonical(0.9, 'g/L')!.value).toBeCloseTo(0.9);
    expect(toCanonical(90, 'mg/dL')!.value).toBeCloseTo(0.9);
    expect(toCanonical(5, 'mmol/L')).toMatchObject({ family: 'SUBSTANCE_CONC' });
    expect(toCanonical(5, 'furlongs')).toBeNull();
    expect(unitInfo('µg/dL').family).toBe('MASS_CONC'); expect(unitInfo('UG/DL').family).toBe('MASS_CONC');
    expect(unitInfo(undefined).recognised).toBe(false);
  });
  it('mass and molar concentration are different families (no analyte-specific guess)', () => {
    expect(unitInfo('mg/dL').family).not.toBe(unitInfo('mmol/L').family);
  });
});

describe('wallet results from the 1.17.0 event', () => {
  it('keeps the original value/unit/interval/method/provenance and adds a normalised copy', () => {
    const [r] = resultsFromEvent(ev([glu(90, 'mg/dL', { refLow: 70, refHigh: 100, flag: 'NORMAL' })], { verifyRef: 'vr_abc' }), 'kx_rec_1');
    expect(r).toMatchObject({ value: 90, unit: 'mg/dL', refLow: 70, refHigh: 100, method: 'Hexokinase', verifyStatus: 'VERIFIED', verifyRef: 'vr_abc', performingLab: lab, normalised: { unit: 'g/L', family: 'MASS_CONC' } });
    expect(r.normalised!.value).toBeCloseTo(0.9);
  });
  it('drops malformed items instead of repairing them', () => {
    expect(resultsFromEvent(ev([{ analyteName: 'x', valueType: 'NUMERIC', value: 'abc' }, { valueType: 'TEXT', value: 'a' }, { analyteName: 'ok', valueType: 'TEXT', value: 'negative' }]), 'r')).toHaveLength(1);
  });
  it('analyte key prefers LOINC, otherwise a normalised name', () => {
    expect(analyteKeyOf({ loincNum: '2345-7', analyteName: 'Glucose' })).toBe('loinc:2345-7');
    expect(analyteKeyOf({ analyteName: '  Glucose  ' })).toBe(analyteKeyOf({ analyteName: 'glucose' }));
  });
});

describe('trends only when method and unit family match', () => {
  const mk = (id: string, at: string, value: number, unit: string, o: any = {}, ver = 1): WalletResult[] => resultsFromEvent(ev([glu(value, unit, o)], { reportId: id, reportVersion: ver, collectedAt: at }), `rec_${id}`);
  it('same method, mg/dL and g/L join one series on the canonical unit', () => {
    const t = buildTrends([...mk('a', '2027-01-01', 90, 'mg/dL'), ...mk('b', '2027-03-01', 1.1, 'g/L')]);
    expect(t).toHaveLength(1);
    expect(t[0].series).toHaveLength(1);
    expect(t[0].series[0].points.map((p) => p.originalUnit)).toEqual(['mg/dL', 'g/L']);
    expect(t[0].series[0].points[0].value).toBeCloseTo(0.9);
    expect(t[0].separate).toHaveLength(0);
  });
  it('another method is shown separately, with a reason', () => {
    const t = buildTrends([...mk('a', '2027-01-01', 90, 'mg/dL'), ...mk('b', '2027-02-01', 92, 'mg/dL'), ...mk('c', '2027-03-01', 95, 'mg/dL', { method: 'Glucose oxidase' })]);
    expect(t[0].series).toHaveLength(1); expect(t[0].series[0].points).toHaveLength(2);
    expect(t[0].separate).toEqual([expect.objectContaining({ recordId: 'rec_c', reason: 'METHOD_DIFFERS' })]);
  });
  it('a different unit family (mmol/L vs mg/dL) is separate, never converted', () => {
    const t = buildTrends([...mk('a', '2027-01-01', 90, 'mg/dL'), ...mk('b', '2027-02-01', 92, 'mg/dL'), ...mk('c', '2027-03-01', 5.1, 'mmol/L')]);
    expect(t[0].separate).toEqual([expect.objectContaining({ recordId: 'rec_c', reason: 'UNIT_FAMILY_DIFFERS', originalValue: 5.1, originalUnit: 'mmol/L' })]);
  });
  it('unknown method or unit is never trended (fail safe)', () => {
    const t = buildTrends([...mk('a', '2027-01-01', 90, 'mg/dL', { method: undefined }), ...mk('b', '2027-02-01', 9, 'weird')]);
    expect(t[0].series).toHaveLength(0);
    expect(t[0].separate.map((s) => s.reason).sort()).toEqual(['METHOD_UNKNOWN', 'UNIT_UNKNOWN']);
  });
  it('only the newest version of a report counts; withdrawn results are never trended', () => {
    const v1 = mk('a', '2027-01-01', 90, 'mg/dL', {}, 1); const v2 = mk('a', '2027-01-01', 99, 'mg/dL', {}, 2);
    const t = buildTrends([...v1, ...v2]);
    expect(t[0].series[0].points).toHaveLength(1); expect(t[0].series[0].points[0].originalValue).toBe(99);
    const w = { ...v2[0], verifyStatus: 'WITHDRAWN' as const };
    expect(buildTrends([w])[0].separate[0].reason).toBe('WITHDRAWN');
  });
  it('qualitative results are listed, not trended', () => {
    const r = resultsFromEvent(ev([{ analyteName: 'HBsAg', valueType: 'QUALITATIVE', value: 'Negative' }]), 'r');
    expect(buildTrends(r)[0].separate[0].reason).toBe('NOT_NUMERIC');
  });
});
