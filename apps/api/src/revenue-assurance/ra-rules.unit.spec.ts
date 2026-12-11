import {
  assertTerms, assessCompletion, caseEconomics, computeFee, eligibleBasis, entitlement, leakageMetrics, partnerRisk, selectPolicy, twinSimulate, detectionQuality, partnerPatterns, reviewQueue, recurringWeaknesses, supplierPriceIncreases,
  type EntitlementInput, type EvidenceRow, type PolicyRow, type QuoteLine,
} from './ra-rules';
import { narrativeIsGrounded } from '../ai-gateway/ai-gateway-public';

const ev = (id: string, sourceKind: string, originRef: string, over: Partial<EvidenceRow> = {}): EvidenceRow => ({ id, category: 'PROCEDURE_COMPLETED', sourceKind, originRef, claim: 'OCCURRED', revoked: false, supersedesId: null, ...over });
const line = (componentId: string, kind: string, unitPriceMinor: number, over: Partial<QuoteLine> = {}): QuoteLine => ({ componentId, kind, quantity: 1, unitPriceMinor, currency: 'EGP', inclusion: 'INCLUDED', ...over });

const base: EntitlementInput = {
  caseCancelled: false,
  attribution: { source: 'KIOREX_MARKETPLACE', authoritativeAt: new Date('2027-01-01'), windowEndsAt: new Date('2027-04-01') },
  attributionDisputed: false, existingPatientApproved: false, existingPatientPending: false,
  agreement: { feeType: 'FIXED', terms: { fixedMinor: 1000, existingPatientExcluded: true }, coveredSources: ['KIOREX_MARKETPLACE'], coveredProcedures: [], basisComponents: [], currency: 'EGP', effectiveFrom: new Date('2026-01-01'), effectiveTo: null },
  procedureId: 'proc', quotation: { acceptedAt: new Date('2027-02-01'), currency: 'EGP', lines: [line('surg', 'MEDICAL', 50_000)] },
  evidence: [ev('1', 'HOSPITAL', 'adm-1')],
};
const reason = (over: Partial<EntitlementInput>) => { const r = entitlement({ ...base, ...over }); return r.status === 'ELIGIBLE' ? 'ELIGIBLE' : r.reason; };

describe('revenue assurance rules', () => {
  it('never carries a default rate: a percentage fee needs a rate, named components and a legal approval', () => {
    expect(() => assertTerms('PERCENT', {}, ['KIOREX_MARKETPLACE'], 'KIOREX', ['MEDICAL'], 'L-1')).toThrow('rateBps');
    expect(() => assertTerms('PERCENT', { rateBps: 500 }, ['KIOREX_MARKETPLACE'], 'KIOREX', ['MEDICAL'], null)).toThrow('legal approval');
    expect(() => assertTerms('PERCENT', { rateBps: 500 }, ['KIOREX_MARKETPLACE'], 'KIOREX', [], 'L-1')).toThrow('eligible components');
  });
  it('the platform can never charge a per-case fee on a partner-owned channel', () => {
    for (const s of ['AGENCY_DIRECT', 'HOSPITAL_DIRECT', 'PRACTITIONER_DIRECT']) expect(() => assertTerms('FIXED', { fixedMinor: 1 }, [s], 'KIOREX', [], null)).toThrow('partner-owned');
    expect(() => assertTerms('SUBSCRIPTION', {}, ['AGENCY_DIRECT'], 'KIOREX', [], null)).not.toThrow();
  });
  it('charges only the eligible components, never total value', () => {
    const lines = [line('surg', 'MEDICAL', 50_000, { taxMinor: 7_000 }), line('hotel', 'NON_MEDICAL', 30_000), line('extra', 'MEDICAL', 9_000, { inclusion: 'OPTIONAL' })];
    expect(eligibleBasis(lines, ['MEDICAL'], 'EGP')).toBe(50_000);
    expect(() => eligibleBasis([line('x', 'MEDICAL', 1, { currency: 'USD' })], ['MEDICAL'], 'EGP')).toThrow('currency');
  });
  it('computes percent, tiers, caps and discounts in exact minor units', () => {
    expect(computeFee('PERCENT', { rateBps: 333 }, 10_001)).toBe(333);
    expect(computeFee('TIERED', { tiers: [{ upToMinor: 10_000, rateBps: 1000 }, { rateBps: 500 }] }, 30_000)).toBe(2_000);
    expect(computeFee('PERCENT', { rateBps: 1000, maxMinor: 700, discountBps: 5000 }, 10_000)).toBe(350);
    expect(computeFee('PERCENT', { rateBps: 1000, minMinor: 2_000 }, 10_000)).toBe(2_000);
    expect(computeFee('FIXED', { fixedMinor: 500, exempt: true }, 0)).toBe(0);
  });
  it('selects the most specific approved policy in force; none means unknown', () => {
    const p = (id: string, over: Partial<PolicyRow>): PolicyRow => ({ id, market: 'EG', partnerRef: null, serviceCategory: null, caseType: null, source: null, agreementKey: null, windowDays: 90, effectiveFrom: new Date('2026-01-01'), effectiveTo: null, status: 'APPROVED', ...over });
    const ctx = { market: 'EG', source: 'KIOREX_MARKETPLACE', at: new Date('2027-01-01') };
    expect(selectPolicy([p('a', {}), p('b', { source: 'KIOREX_MARKETPLACE' }), p('draft', { source: 'KIOREX_MARKETPLACE', status: 'DRAFT', partnerRef: null })], ctx)!.id).toBe('b');
    expect(selectPolicy([p('c', { market: 'SA' })], ctx)).toBeNull();
    expect(selectPolicy([p('d', { effectiveTo: new Date('2026-06-01') })], ctx)).toBeNull();
  });
  it('one origin is one source; hotel stay or admission never proves surgery; a patient report alone is unverified', () => {
    expect(assessCompletion([ev('1', 'AGENCY', 'same'), ev('2', 'BOOKING_SYSTEM', 'same')]).confidence).toBe('REPORTED');
    expect(assessCompletion([ev('1', 'AGENCY', 'a'), ev('2', 'FINANCIAL_RECORD', 'b')]).confidence).toBe('CORROBORATED');
    expect(assessCompletion([ev('1', 'AGENCY', 'h', { category: 'HOTEL_STAY' }), ev('2', 'HOSPITAL', 'a', { category: 'HOSPITAL_ADMISSION' })]).confidence).toBe('PARTIAL');
    expect(assessCompletion([ev('1', 'PATIENT', 'p')]).confidence).toBe('UNVERIFIED');
    expect(assessCompletion([ev('1', 'HOSPITAL', 'a'), ev('2', 'SURGEON', 'b', { claim: 'DID_NOT_OCCUR' })]).confidence).toBe('CONTRADICTED');
    expect(assessCompletion([ev('1', 'HOSPITAL', 'a'), ev('2', 'HOSPITAL', 'a', { supersedesId: '1', revoked: true })]).confidence).toBe('REVOKED');
  });
  it('owes nothing without attribution, coverage, window, accepted quote and confirmed milestone', () => {
    expect(reason({})).toBe('ELIGIBLE');
    expect(reason({ attribution: null })).toBe('MISSING_ATTRIBUTION');
    expect(reason({ attributionDisputed: true })).toBe('ATTRIBUTION_DISPUTED');
    expect(reason({ attribution: { ...base.attribution!, source: 'AGENCY_DIRECT' } })).toBe('SOURCE_NOT_COVERED');
    expect(reason({ existingPatientApproved: true })).toBe('EXISTING_PATIENT_EXCLUDED');
    expect(reason({ attribution: { ...base.attribution!, windowEndsAt: null } })).toBe('NO_ATTRIBUTION_WINDOW');
    expect(reason({ attribution: { ...base.attribution!, windowEndsAt: new Date('2027-01-15') } })).toBe('ATTRIBUTION_WINDOW_EXPIRED');
    expect(reason({ quotation: null })).toBe('NO_ACCEPTED_QUOTATION');
    expect(reason({ evidence: [] })).toBe('MILESTONE_NOT_CONFIRMED');
    expect(reason({ evidence: [], caseCancelled: true })).toBe('LEGITIMATE_CANCELLATION');
    expect(reason({ evidence: [ev('p', 'PATIENT', 'p')] })).toBe('MILESTONE_NOT_CONFIRMED');
  });
  it('states no leakage rate when too much cannot be observed, and keeps suspected apart from confirmed', () => {
    const fees = [{ state: 'INVOICED', amountMinor: 1000, collectedMinor: 400, dueAt: new Date('2027-01-01') }, { state: 'REVERSED', amountMinor: 999, collectedMinor: 0, dueAt: null }];
    const alerts = [{ status: 'CONFIRMED', exposureMinor: 100, category: 'x' }, { status: 'SUSPECTED', exposureMinor: null, category: 'y' }];
    const i = { currency: 'EGP', fees, alerts, recoveries: [{ recoveredMinor: 100, costMinor: null }], coveredCases: 10, observableCases: 5, statementsExpected: 10, statementsReceived: 5, now: new Date('2027-02-01') };
    const low = leakageMetrics(i);
    expect(low).toMatchObject({ eligibleFeeMinor: 1000, outstandingMinor: 600, overdueMinor: 600, confirmedLeakageMinor: 100, suspectedLeakageMinor: 0, suspectedWithUnknownAmount: 1, confirmedLeakageRateBps: null, netRecoveryMinor: null });
    expect(low.limitations).toContain('LEAKAGE_RATE_NOT_STATED_COVERAGE_TOO_LOW');
    expect(leakageMetrics({ ...i, observableCases: 10 }).confirmedLeakageRateBps).toBe(1000);
  });
  it('partner indicators flag a small sample and never penalise', () => {
    const r = partnerRisk({ cases: 3, casesWithEvidence: 1, statementsExpected: 3, statementsReceived: 1, overdueObligations: 1, confirmedDiscrepancies: 0, openDisputes: 0, resolvedDisputes: 0, corrections: 0, minSample: 20 });
    expect(r).toMatchObject({ confidence: 'INSUFFICIENT_SAMPLE', automaticPenalty: false });
  });
  it('unit economics: unknown cost stays unknown, an actual replaces its estimate', () => {
    const c = (kind: string, amountMinor: number, basis = 'ACTUAL') => ({ kind, amountMinor, basis, currency: 'EGP', sourceRef: `${kind}-${basis}` });
    const partial = caseEconomics({ caseId: 'c', currency: 'EGP', grossPackageMinor: 100, agencyRevenueMinor: 90, costs: [c('HOSPITAL', 10)] });
    expect(partial.contributionMarginMinor).toBeNull();
    expect(partial.unknownCostKinds).toContain('SURGEON');
    const full = caseEconomics({ caseId: 'c', currency: 'EGP', grossPackageMinor: 100, agencyRevenueMinor: 90, costs: [c('HOSPITAL', 10, 'ESTIMATE'), c('HOSPITAL', 20), c('SURGEON', 5), c('ACCOMMODATION', 5), c('TRANSPORT', 5), c('COORDINATOR_LABOUR', 5)] });
    expect(full.contributionMarginMinor).toBe(50);
  });
  it('the twin is a labelled simulation limited by coordinator capacity', () => {
    const r = twinSimulate({ currency: 'EGP', casesPerMonth: 10, avgRevenueMinor: 1000, avgHotelCostMinor: 100, avgTransportCostMinor: 50, avgOtherVariableCostMinor: 0, coordinators: 1, casesPerCoordinator: 10, coordinatorMonthlyCostMinor: 500 }, { casesDeltaBps: 5000 });
    expect(r).toMatchObject({ basis: 'SIMULATION', scenario: { demandCases: 15, servedCases: 10, unservedCases: 5 }, contributionDeltaMinor: 0 });
  });
});

describe('layer 9 patterns and quality', () => {
  const now = new Date('2027-06-01');
  const days = (n: number) => new Date(now.getTime() - n * 86_400_000);
  it('flags a pattern only with enough sample, and always with its evidence', () => {
    const cases = Array.from({ length: 20 }, (_, i) => ({ id: `c${i}`, createdAt: days(10), cancelled: i < 7, accepted: true }));
    const run = (n: number) => partnerPatterns({ cases: cases.slice(0, n), statements: [], fees: [], now }).find((p) => p.pattern === 'UNUSUAL_CANCELLATIONS')!;
    expect(run(20)).toMatchObject({ status: 'REVIEW', count: 7, sample: 20 });
    expect(run(20).evidence).toHaveLength(7);
    expect(run(19)).toMatchObject({ status: 'SAMPLE_TOO_SMALL', evidence: [] });
    const statements = [1, 2, 3].map((i) => ({ id: `s${i}`, periodEnd: days(60), createdAt: now, differing: 1 }));
    expect(partnerPatterns({ cases: [], statements, fees: [], now }).filter((p) => p.status === 'REVIEW').map((p) => p.pattern)).toEqual(['REPEATED_LATE_REPORTING', 'REPEATED_FINANCIAL_DISCREPANCIES']);
  });
  it('measures precision only from human decisions and never claims recall', () => {
    const a = (status: string, investigationId: string | null) => ({ ruleId: 'R', status, investigationId });
    expect(detectionQuality([a('CONFIRMED', 'i1'), a('DISMISSED', 'i2'), a('DISMISSED', null), a('SUSPECTED', null)])).toEqual([{ ruleId: 'R', raised: 4, confirmed: 1, rejected: 1, pending: 1, clearedByData: 1, precisionBps: 5000 }]);
    expect(detectionQuality([a('SUSPECTED', null)])[0]!.precisionBps).toBeNull();
  });
  it('reports only rates that went up between the last two contract versions', () => {
    const rates = (n: number) => [{ key: 'room', unitPriceMinor: n, currency: 'EGP' }];
    expect(supplierPriceIncreases([{ supplierId: 's', version: 1, ratesJson: rates(100) }, { supplierId: 's', version: 2, ratesJson: rates(120) }])).toEqual([{ supplierId: 's', key: 'room', fromMinor: 100, toMinor: 120, currency: 'EGP', version: 2 }]);
    expect(supplierPriceIncreases([{ supplierId: 's', version: 1, ratesJson: rates(100) }])).toEqual([]);
  });
});

describe('advisor', () => {
  it('orders by severity then money, and lists only what recurs', () => {
    const a = (severity: string, exposureMinor: number | null, id: string) => ({ id, severity, exposureMinor, detectedAt: new Date(0) });
    expect(reviewQueue([a('HIGH', 900, 'h'), a('CRITICAL', null, 'c0'), a('CRITICAL', 5, 'c5')]).map((x) => x.id)).toEqual(['c5', 'c0', 'h']);
    expect(recurringWeaknesses([1, 2, 3].map(() => ({ ruleId: 'R', category: 'C' })).concat({ ruleId: 'S', category: 'C' }))).toEqual([{ ruleId: 'R', category: 'C', count: 3 }]);
  });
  it('discards model wording that adds a number or accuses', () => {
    const facts = JSON.stringify({ rule: 'X', exposureMinor: 5000 });
    expect(narrativeIsGrounded('One finding with exposure 5000 needs review.', facts)).toBe(true);
    expect(narrativeIsGrounded('Exposure is 7500.', facts)).toBe(false);
    expect(narrativeIsGrounded('This looks like fraud.', facts)).toBe(false);
    expect(narrativeIsGrounded('', facts)).toBe(false);
  });
});
