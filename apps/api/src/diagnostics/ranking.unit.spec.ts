import { accreditationOf, distanceKm, openNow } from './facility-facts';
import { rankLabs, type LabCandidate } from './ranking';

const lab = (labId: string, prices: Record<string, number>, o: Partial<LabCandidate> = {}): LabCandidate => ({ labId, name: labId, prices, ...o });
const req = { testCodes: ['CBC', 'TSH'] };

describe('lab matching rule order', () => {
  it('1 complete coverage first: partial labs are never ranked, they are listed with what is missing', () => {
    const r = rankLabs(req, [lab('a', { CBC: 10 }), lab('b', { CBC: 50, TSH: 50 })]);
    expect(r.order).toEqual(['b']);
    expect(r.partial).toEqual([{ labId: 'a', name: 'a', covers: ['CBC'], missing: ['TSH'] }]);
  });
  it('2 clinical suitability removes a lab however cheap it is', () => {
    expect(rankLabs(req, [lab('cheap', { CBC: 1, TSH: 1 }, { unsuitable: ['TSH'] }), lab('ok', { CBC: 50, TSH: 50 })]).order).toEqual(['ok']);
  });
  it('3 patient choice beats price; the home filter and distance cap are patient choices', () => {
    expect(rankLabs({ ...req, preferredLabId: 'dear' }, [lab('cheap', { CBC: 1, TSH: 1 }), lab('dear', { CBC: 90, TSH: 90 })]).order).toEqual(['dear', 'cheap']);
    expect(rankLabs({ ...req, wantsHome: true }, [lab('walkin', { CBC: 1, TSH: 1 }), lab('home', { CBC: 9, TSH: 9 }, { homeCollection: true, collectionFeeMinor: 5 })]).order).toEqual(['home']);
    expect(rankLabs({ ...req, maxDistanceKm: 5 }, [lab('far', { CBC: 1, TSH: 1 }, { distanceKm: 30 }), lab('unknown', { CBC: 1, TSH: 1 }, { distanceKm: null }), lab('near', { CBC: 9, TSH: 9 }, { distanceKm: 2 })]).order).toEqual(['near']);
  });
  it('4 lowest TOTAL cost (home collection fee included), 5 fastest TAT, 6 fewest visits, 7 sample integrity, 8 stable id', () => {
    const home = { ...req, wantsHome: true };
    expect(rankLabs(home, [lab('a', { CBC: 10, TSH: 10 }, { homeCollection: true, collectionFeeMinor: 100 }), lab('b', { CBC: 30, TSH: 30 }, { homeCollection: true, collectionFeeMinor: 0 })]).order).toEqual(['b', 'a']);
    const tat = (h: number) => ({ CBC: h, TSH: h });
    expect(rankLabs(req, [lab('slow', { CBC: 5, TSH: 5 }, { turnaroundHours: tat(48) }), lab('fast', { CBC: 5, TSH: 5 }, { turnaroundHours: tat(6) }), lab('unknown', { CBC: 5, TSH: 5 })]).order).toEqual(['fast', 'slow', 'unknown']);
    expect(rankLabs(req, [lab('two', { CBC: 5, TSH: 5 }, { visits: 2 }), lab('one', { CBC: 5, TSH: 5 }, { visits: 1 })]).order).toEqual(['one', 'two']);
    expect(rankLabs(req, [lab('risky', { CBC: 5, TSH: 5 }, { sampleIntegrityRisk: 3 }), lab('safe', { CBC: 5, TSH: 5 }, { sampleIntegrityRisk: 1 })]).order).toEqual(['safe', 'risky']);
    expect(rankLabs(req, [lab('z', { CBC: 5, TSH: 5 }), lab('a', { CBC: 5, TSH: 5 })]).order).toEqual(['a', 'z']);
  });
  it('NEVER ranked by commission: the order is invariant to any commission rate', () => {
    const base = [lab('a', { CBC: 10, TSH: 10 }, { turnaroundHours: { CBC: 24, TSH: 24 } }), lab('b', { CBC: 12, TSH: 12 }, { turnaroundHours: { CBC: 6, TSH: 6 } }), lab('c', { CBC: 10, TSH: 10 }, { turnaroundHours: { CBC: 12, TSH: 12 } }), lab('d', { CBC: 40, TSH: 40 })];
    const want = rankLabs(req, base).order;
    for (const seed of [0, 1, 7, 500, 2500, 10_000, 99_999]) {
      const noisy = base.map((c, i) => ({ ...c, commissionBps: (seed * (i + 3)) % 10_000, commissionRate: seed / 100, takeRateBps: 10_000 - seed, platformFeeMinor: seed * 7 } as LabCandidate));
      expect(rankLabs(req, noisy).order).toEqual(want);
      expect(rankLabs(req, [...noisy].reverse()).order).toEqual(want);
      expect(JSON.stringify(rankLabs(req, noisy).ranked)).not.toMatch(/commission|takeRate|platformFee/i);
    }
  });
  it('no automatic splitting: a split is only a plan the patient must choose, and never when specimens need coordinated processing', () => {
    const only = rankLabs(req, [lab('a', { CBC: 5 }), lab('b', { TSH: 5 })]);
    expect(only.ranked).toEqual([]); expect(only.split).toMatchObject({ allowed: true, reason: 'PATIENT_MUST_CHOOSE' });
    const coord = rankLabs(req, [lab('a', { CBC: 5 }, { coordinatedWith: { CBC: ['TSH'] } }), lab('b', { TSH: 5 })]);
    expect(coord.split).toEqual({ allowed: false, reason: 'COORDINATED_PROCESSING' });
    expect(rankLabs(req, [lab('a', { CBC: 5 })]).split).toEqual({ allowed: false, reason: 'NO_COVERAGE' });
    expect(rankLabs(req, [lab('a', { CBC: 5, TSH: 5 })]).split).toEqual({ allowed: false, reason: 'NOT_NEEDED' });
  });
});

describe('facility facts: accreditation only from verified records', () => {
  const ok = { verification: 'VERIFIED', accreditationBody: 'Synthetic Body', accreditationValidUntil: new Date('2099-01-01'), accreditationScope: ['CBC'], verifiedAt: new Date('2027-01-01') };
  it('shows it only for a VERIFIED, unexpired record that states an expiry', () => {
    expect(accreditationOf(ok)).toMatchObject({ status: 'VERIFIED', body: 'Synthetic Body', scopeTests: ['CBC'] });
    expect(accreditationOf(null)).toEqual({ status: 'NOT_VERIFIED', reason: 'NO_RECORD' });
    expect(accreditationOf({ ...ok, verification: 'NOT_VERIFIED' })).toMatchObject({ status: 'NOT_VERIFIED' });
    expect(accreditationOf({ ...ok, verification: 'REVOKED' })).toEqual({ status: 'NOT_VERIFIED', reason: 'REVOKED' });
    expect(accreditationOf({ ...ok, accreditationValidUntil: new Date('2000-01-01') })).toEqual({ status: 'NOT_VERIFIED', reason: 'EXPIRED' });
    expect(accreditationOf({ ...ok, accreditationValidUntil: null })).toEqual({ status: 'NOT_VERIFIED', reason: 'NO_EXPIRY_STATED' });
    expect(accreditationOf({ ...ok, accreditationBody: null })).toEqual({ status: 'NOT_VERIFIED', reason: 'NO_BODY' });
  });
  it('hours and distance are declared facts; unknown stays unknown', () => {
    const h = { mon: ['08:00-20:00'] };
    expect(openNow(h, new Date('2027-01-04T08:00:00Z'), 120)).toBe(true); // Monday 10:00 local
    expect(openNow(h, new Date('2027-01-04T20:00:00Z'), 120)).toBe(false);
    expect(openNow(null)).toBeNull();
    expect(distanceKm({ lat: 30.04, lng: 31.23 }, { lat: 30.04, lng: 31.23 })).toBe(0);
    expect(distanceKm({ lat: 30, lng: 31 }, {})).toBeNull();
  });
});
