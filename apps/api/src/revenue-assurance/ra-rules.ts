/**
 * Revenue assurance: the pure rules. No I/O, no clock of its own, no default rate, window or threshold.
 * Every money figure is integer minor units in one named currency; an unknown figure is `null`, never 0.
 */

export const SOURCES = ['KIOREX_MARKETPLACE', 'AGENCY_DIRECT', 'HOSPITAL_DIRECT', 'PRACTITIONER_DIRECT', 'KIORLY_PROVIDER_CHANNEL', 'AUTHORIZED_PARTNER_REFERRAL', 'CORPORATE_SPONSOR', 'OTHER_APPROVED_CHANNEL', 'UNKNOWN', 'DISPUTED'] as const;
export type Source = (typeof SOURCES)[number];

export const PLATFORM_PARTY = 'KIOREX';
/** Channels where the partner owns the customer: the platform can never charge a per-case fee on them (mutual protection). */
export const PARTNER_OWNED_SOURCES: readonly Source[] = ['AGENCY_DIRECT', 'HOSPITAL_DIRECT', 'PRACTITIONER_DIRECT', 'KIORLY_PROVIDER_CHANNEL'];

export const FEE_TYPES = ['NONE', 'FIXED', 'PER_CASE', 'PERCENT', 'TIERED', 'SUBSCRIPTION'] as const;
export type FeeType = (typeof FEE_TYPES)[number];

export interface FeeTerms {
  fixedMinor?: number;
  rateBps?: number;
  /** Ascending `upToMinor`; the last tier may omit it. */
  tiers?: Array<{ upToMinor?: number; rateBps: number }>;
  minMinor?: number;
  maxMinor?: number;
  discountBps?: number;
  exempt?: boolean;
  existingPatientExcluded?: boolean;
  /** Evidence category that makes the fee eligible. */
  milestone?: string;
  settlementDays?: number;
  reportingDays?: number;
  remedies?: string[];
}

export class RaRuleError extends Error {
  constructor(public readonly code: string, message: string) { super(message); }
}
const int = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;
const bps = (n: unknown): n is number => int(n) && n <= 10_000;

export function assertTerms(feeType: FeeType, terms: FeeTerms, coveredSources: string[], providerPartyRef: string, basisComponents: string[], legalApprovalRef: string | null | undefined): void {
  const fail = (m: string): never => { throw new RaRuleError('RA_AGREEMENT_TERMS_INVALID', m); };
  if (!coveredSources.length || coveredSources.some((s) => !(SOURCES as readonly string[]).includes(s) || s === 'UNKNOWN' || s === 'DISPUTED')) fail('coveredSources must name approved acquisition sources');
  const perCase = feeType !== 'NONE' && feeType !== 'SUBSCRIPTION';
  if (perCase && providerPartyRef === PLATFORM_PARTY && coveredSources.some((s) => (PARTNER_OWNED_SOURCES as readonly string[]).includes(s))) {
    throw new RaRuleError('RA_PARTNER_OWNED_CHANNEL', 'a platform per-case fee cannot cover a partner-owned acquisition source');
  }
  if ((feeType === 'FIXED' || feeType === 'PER_CASE') && !int(terms.fixedMinor)) fail('fixedMinor is required');
  if (feeType === 'PERCENT' && !bps(terms.rateBps)) fail('rateBps (0-10000) is required');
  if (feeType === 'TIERED') {
    const t = terms.tiers ?? [];
    if (!t.length || t.some((x, i) => !bps(x.rateBps) || (i < t.length - 1 ? !int(x.upToMinor) || (i > 0 && x.upToMinor! <= t[i - 1].upToMinor!) : false))) fail('tiers must ascend');
  }
  if ((feeType === 'PERCENT' || feeType === 'TIERED')) {
    if (!legalApprovalRef) throw new RaRuleError('RA_LEGAL_APPROVAL_REQUIRED', 'a percentage-based fee needs a recorded legal approval');
    if (!basisComponents.length) fail('a percentage-based fee must name the eligible components; it is never charged on total value by default');
  }
  for (const k of ['minMinor', 'maxMinor'] as const) if (terms[k] !== undefined && !int(terms[k])) fail(`${k} must be a whole number of minor units`);
  if (terms.discountBps !== undefined && !bps(terms.discountBps)) fail('discountBps must be 0-10000');
  if (terms.milestone && !(EVIDENCE_CATEGORIES as readonly string[]).includes(terms.milestone)) fail('unknown entitlement milestone');
}

export interface QuoteLine { lineId?: string; componentId: string; kind?: string; quantity: number; unitPriceMinor: number; taxMinor?: number; currency: string; inclusion?: string; settlementRecipientRef?: string; responsibleProviderRef?: string }

/** Eligible basis: only INCLUDED lines of the named component ids or kinds, never taxes, never excluded or optional-not-taken lines. */
export function eligibleBasis(lines: QuoteLine[], basisComponents: string[], currency: string): number {
  let sum = 0;
  for (const l of lines) {
    if (l.inclusion && l.inclusion !== 'INCLUDED') continue;
    if (!basisComponents.includes(l.componentId) && !(l.kind && basisComponents.includes(l.kind))) continue;
    if (l.currency !== currency) throw new RaRuleError('RA_CURRENCY_MISMATCH', 'quotation line currency differs from the agreement');
    sum += l.quantity * l.unitPriceMinor;
  }
  return sum;
}

/** Fee in minor units from the snapshot terms. Rounding is half-up on the final amount. */
export function computeFee(feeType: FeeType, terms: FeeTerms, basisMinor: number): number {
  if (terms.exempt || feeType === 'NONE' || feeType === 'SUBSCRIPTION') return 0;
  const pct = (amount: number, rate: number) => Number((BigInt(amount) * BigInt(rate) + 5_000n) / 10_000n);
  let fee = 0;
  if (feeType === 'FIXED' || feeType === 'PER_CASE') fee = terms.fixedMinor!;
  else if (feeType === 'PERCENT') fee = pct(basisMinor, terms.rateBps!);
  else {
    let from = 0;
    for (const t of terms.tiers!) {
      const to = Math.min(basisMinor, t.upToMinor ?? basisMinor);
      if (to > from) fee += pct(to - from, t.rateBps);
      from = Math.max(from, to);
    }
  }
  if (terms.minMinor !== undefined) fee = Math.max(fee, terms.minMinor);
  if (terms.maxMinor !== undefined) fee = Math.min(fee, terms.maxMinor);
  if (terms.discountBps) fee -= pct(fee, terms.discountBps);
  return fee;
}

// ── Attribution window ───────────────────────────────────────────────────

export interface PolicyRow { id: string; market: string; partnerRef: string | null; serviceCategory: string | null; caseType: string | null; source: string | null; agreementKey: string | null; windowDays: number; effectiveFrom: Date; effectiveTo: Date | null; status: string }
export interface PolicyContext { market: string; partnerRef?: string | null; serviceCategory?: string | null; caseType?: string | null; source: string; agreementKey?: string | null; at: Date }

/** The most specific APPROVED policy in force at `at`; a tie on specificity goes to the newest effective date. None = null. */
export function selectPolicy(rows: PolicyRow[], c: PolicyContext): PolicyRow | null {
  const dims = ['partnerRef', 'serviceCategory', 'caseType', 'source', 'agreementKey'] as const;
  const fits = rows.filter((r) => r.status === 'APPROVED' && r.market === c.market && r.effectiveFrom <= c.at && (!r.effectiveTo || r.effectiveTo > c.at) && dims.every((d) => r[d] === null || r[d] === (c[d] ?? null)));
  const score = (r: PolicyRow) => dims.filter((d) => r[d] !== null).length;
  return fits.sort((a, b) => score(b) - score(a) || b.effectiveFrom.getTime() - a.effectiveFrom.getTime())[0] ?? null;
}

// ── Completion evidence ──────────────────────────────────────────────────

export const EVIDENCE_CATEGORIES = ['CONSULTATION_COMPLETED', 'ASSESSMENT_COMPLETED', 'QUOTATION_ACCEPTED', 'FACILITY_RESERVATION', 'HOSPITAL_ADMISSION', 'PROCEDURE_COMPLETED', 'DISCHARGE_RECORDED', 'INVOICE_ISSUED', 'PAYMENT_RECEIVED', 'AGENCY_SERVICE_FULFILLED', 'REFUND_RECORDED', 'HOTEL_STAY', 'AIRPORT_TRANSFER'] as const;
export const SOURCE_KINDS = ['PATIENT', 'SURGEON', 'HOSPITAL', 'SURGICAL_CENTER', 'AGENCY', 'BOOKING_SYSTEM', 'HIS', 'FINANCIAL_RECORD', 'PAYMENT_EVENT'] as const;
/** Sources that may on their own establish that a surgical procedure happened. */
const AUTHORITATIVE_FOR_PROCEDURE = new Set(['HOSPITAL', 'SURGICAL_CENTER', 'HIS', 'SURGEON']);
/** These never prove surgery by themselves. */
const SUPPORTING_ONLY = new Set(['HOSPITAL_ADMISSION', 'HOTEL_STAY', 'AIRPORT_TRANSFER', 'FACILITY_RESERVATION', 'QUOTATION_ACCEPTED', 'INVOICE_ISSUED', 'PAYMENT_RECEIVED']);

export type Confidence = 'CONFIRMED_BY_AUTHORITATIVE_SOURCE' | 'CORROBORATED' | 'REPORTED' | 'PARTIAL' | 'CONTRADICTED' | 'DISPUTED' | 'UNVERIFIED' | 'REVOKED' | 'SUPERSEDED';
export interface EvidenceRow { id: string; category: string; sourceKind: string; originRef: string; claim: string; revoked: boolean; supersedesId: string | null }

/** Rows nothing has superseded and that are not revocations. */
export function liveEvidence<T extends EvidenceRow>(rows: T[]): T[] {
  const gone = new Set(rows.map((r) => r.supersedesId).filter(Boolean));
  return rows.filter((r) => !gone.has(r.id) && !r.revoked);
}

export function assessCompletion(rows: EvidenceRow[], category = 'PROCEDURE_COMPLETED', disputed = false): { confidence: Confidence; independentSources: number } {
  const live = liveEvidence(rows);
  const direct = live.filter((r) => r.category === category);
  const yes = direct.filter((r) => r.claim === 'OCCURRED');
  const no = direct.filter((r) => r.claim === 'DID_NOT_OCCUR');
  // one underlying record is one source, however many times or by whom it is repeated
  const origins = new Set(yes.map((r) => r.originRef)).size;
  const done = (confidence: Confidence) => ({ confidence, independentSources: origins });
  if (disputed) return done('DISPUTED');
  if (yes.length && no.length) return done('CONTRADICTED');
  if (!yes.length) {
    if (no.length) return done('REPORTED');
    if (rows.some((r) => r.category === category) && !direct.length) return done('REVOKED');
    return done(live.some((r) => SUPPORTING_ONLY.has(r.category)) ? 'PARTIAL' : 'UNVERIFIED');
  }
  if (yes.some((r) => AUTHORITATIVE_FOR_PROCEDURE.has(r.sourceKind))) return done('CONFIRMED_BY_AUTHORITATIVE_SOURCE');
  if (yes.every((r) => r.sourceKind === 'PATIENT')) return done('UNVERIFIED');
  return done(origins >= 2 ? 'CORROBORATED' : 'REPORTED');
}
export const confirmsCompletion = (c: Confidence) => c === 'CONFIRMED_BY_AUTHORITATIVE_SOURCE' || c === 'CORROBORATED';

// ── Entitlement ──────────────────────────────────────────────────────────

export interface EntitlementInput {
  caseCancelled: boolean;
  attribution: { source: string; windowEndsAt: Date | null; authoritativeAt: Date } | null;
  attributionDisputed: boolean;
  existingPatientApproved: boolean;
  existingPatientPending: boolean;
  agreement: { feeType: FeeType; terms: FeeTerms; coveredSources: string[]; coveredProcedures: string[]; basisComponents: string[]; currency: string; effectiveFrom: Date; effectiveTo: Date | null };
  procedureId: string | null;
  quotation: { acceptedAt: Date; currency: string; lines: QuoteLine[] } | null;
  evidence: EvidenceRow[];
}
export type Entitlement = { status: 'ELIGIBLE'; amountMinor: number; basisMinor: number; currency: string; reasons: string[] } | { status: 'NOT_ELIGIBLE' | 'UNKNOWN'; reason: string };

export function entitlement(i: EntitlementInput): Entitlement {
  const no = (reason: string): Entitlement => ({ status: 'NOT_ELIGIBLE', reason });
  const unknown = (reason: string): Entitlement => ({ status: 'UNKNOWN', reason });
  if (!i.attribution) return unknown('MISSING_ATTRIBUTION');
  if (i.attributionDisputed || i.attribution.source === 'DISPUTED') return unknown('ATTRIBUTION_DISPUTED');
  if (i.attribution.source === 'UNKNOWN') return unknown('ATTRIBUTION_UNKNOWN');
  if (!i.agreement.coveredSources.includes(i.attribution.source)) return no('SOURCE_NOT_COVERED');
  if (i.agreement.coveredProcedures.length && (!i.procedureId || !i.agreement.coveredProcedures.includes(i.procedureId))) return no('PROCEDURE_NOT_COVERED');
  if (i.agreement.feeType === 'NONE' || i.agreement.feeType === 'SUBSCRIPTION') return no('NO_PER_CASE_FEE');
  if (i.agreement.terms.exempt) return no('EXEMPT');
  if (i.existingPatientApproved && i.agreement.terms.existingPatientExcluded) return no('EXISTING_PATIENT_EXCLUDED');
  if (i.existingPatientPending) return unknown('EXISTING_PATIENT_UNDER_REVIEW');
  if (!i.quotation) return unknown('NO_ACCEPTED_QUOTATION');
  const at = i.quotation.acceptedAt;
  if (at < i.agreement.effectiveFrom || (i.agreement.effectiveTo && at >= i.agreement.effectiveTo)) return no('OUTSIDE_AGREEMENT_PERIOD');
  if (!i.attribution.windowEndsAt) return unknown('NO_ATTRIBUTION_WINDOW');
  if (at < i.attribution.authoritativeAt) return no('ACCEPTED_BEFORE_ACQUISITION');
  if (at > i.attribution.windowEndsAt) return no('ATTRIBUTION_WINDOW_EXPIRED');
  const milestone = i.agreement.terms.milestone ?? 'PROCEDURE_COMPLETED';
  const done = assessCompletion(i.evidence, milestone);
  if (done.confidence === 'CONTRADICTED') return unknown('EVIDENCE_CONTRADICTED');
  if (!confirmsCompletion(done.confidence)) return i.caseCancelled ? no('LEGITIMATE_CANCELLATION') : unknown('MILESTONE_NOT_CONFIRMED');
  if (i.quotation.currency !== i.agreement.currency) return unknown('CURRENCY_MISMATCH');
  const basisMinor = eligibleBasis(i.quotation.lines, i.agreement.basisComponents, i.agreement.currency);
  const needsBasis = i.agreement.feeType === 'PERCENT' || i.agreement.feeType === 'TIERED';
  if (needsBasis && basisMinor === 0) return unknown('NO_ELIGIBLE_COMPONENT');
  const amountMinor = computeFee(i.agreement.feeType, i.agreement.terms, basisMinor);
  if (amountMinor <= 0) return no('ZERO_FEE');
  return { status: 'ELIGIBLE', amountMinor, basisMinor, currency: i.agreement.currency, reasons: [`milestone ${milestone} ${done.confidence}`, `source ${i.attribution.source}`, `fee ${i.agreement.feeType}`] };
}

// ── Leakage detection (deterministic, explainable) ───────────────────────

export type Severity = 'CRITICAL' | 'HIGH' | 'ANALYTICAL';
export interface Finding { ruleId: string; severity: Severity; category: string; evidence: Record<string, unknown>; exposureMinor: number | null; currency: string | null; key: string }

export interface CaseDossier {
  caseId: string;
  cancelled: boolean;
  quotation: { acceptedAt: Date; currency: string; patientPayableMinor: number; quoteHash: string | null; acceptedHash: string | null } | null;
  attributionVersions: number[];
  evidence: Array<EvidenceRow & { sourceOrgRef: string | null; evidenceRef: string }>;
  fees: Array<{ id: string; state: string; amountMinor: number; collectedMinor: number; currency: string; agreementKey: string; dueAt: Date | null }>;
  /** Agreements that would be owed a fee on this case if posted (engine says ELIGIBLE) but have no fee row. */
  missingFees: Array<{ agreementKey: string; amountMinor: number; currency: string }>;
  invoiceLines: Array<{ statementId: string; invoiceRef: string | null; invoiceAmountMinor: number | null; currency: string; feeMinor: number; serviceCompleted: boolean }>;
  paymentDiscrepancy: boolean;
  duplicateFeeEntries: number;
  facilityChangedAfterAttribution: boolean;
  disputedAttributionCount: number;
  /** Posted fees whose snapshot terms no longer reproduce the posted amount. */
  miscalculatedFees: Array<{ feeId: string; postedMinor: number; derivedMinor: number | null; reason: string; currency: string }>;
  /** Partners that owed a completion report for this case and sent none. */
  missingReports: Array<{ partnerRef: string; dueSince: Date }>;
  now: Date;
}

export function detectCase(d: CaseDossier): Finding[] {
  const out: Finding[] = [];
  const add = (ruleId: string, severity: Severity, category: string, evidence: Record<string, unknown>, exposure: { amountMinor: number; currency: string } | null = null, key = '') =>
    out.push({ ruleId, severity, category, evidence, exposureMinor: exposure?.amountMinor ?? null, currency: exposure?.currency ?? null, key: key || ruleId });

  for (const m of d.missingFees) add('COMPLETION_WITHOUT_FEE', 'CRITICAL', 'MISSING_FEE_POSTING', { agreementKey: m.agreementKey }, m, `COMPLETION_WITHOUT_FEE:${m.agreementKey}`);
  for (const m of d.miscalculatedFees) add('FEE_RECALCULATION_MISMATCH', 'HIGH', m.reason === 'EXISTING_PATIENT_EXCLUDED' ? 'EXISTING_PATIENT_EXCLUSION' : 'INCORRECT_FEE_CALCULATION', { feeId: m.feeId, postedMinor: m.postedMinor, derivedMinor: m.derivedMinor, reason: m.reason }, null, `FEE_RECALCULATION_MISMATCH:${m.feeId}`);
  for (const r of d.missingReports) add('MISSING_PARTNER_REPORT', 'HIGH', 'MISSING_COMPLETION_REPORT', { partnerRef: r.partnerRef, dueSince: r.dueSince.toISOString() }, null, `MISSING_PARTNER_REPORT:${r.partnerRef}`);
  if (d.duplicateFeeEntries > 0) add('DUPLICATE_POSTING', 'CRITICAL', 'DUPLICATE_FEE', { count: d.duplicateFeeEntries });
  if (d.paymentDiscrepancy) add('PAYMENT_CONFLICT', 'CRITICAL', 'UNEXPLAINED_DISCREPANCY', { source: 'case payment state' });
  if (d.quotation?.acceptedHash && d.quotation.quoteHash && d.quotation.acceptedHash !== d.quotation.quoteHash) add('ACCEPTED_TERMS_ALTERED', 'CRITICAL', 'UNEXPLAINED_DISCREPANCY', { quoteHash: d.quotation.quoteHash, acceptedHash: d.quotation.acceptedHash });
  const sorted = [...d.attributionVersions].sort((a, b) => a - b);
  if (sorted.some((v, i) => v !== i + 1)) add('ATTRIBUTION_HISTORY_GAP', 'CRITICAL', 'MISSING_ATTRIBUTION', { versions: sorted });
  if (d.quotation && !sorted.length) add('MISSING_ATTRIBUTION', 'HIGH', 'MISSING_ATTRIBUTION', {});

  const done = assessCompletion(d.evidence);
  if (d.cancelled && d.quotation && confirmsCompletion(done.confidence)) add('CANCELLED_WITH_COMPLETION', 'HIGH', 'UNEXPLAINED_DISCREPANCY', { confidence: done.confidence, independentSources: done.independentSources });
  if (done.confidence === 'CONTRADICTED') add('CONFLICTING_REPORTS', 'HIGH', 'UNEXPLAINED_DISCREPANCY', { evidence: liveEvidence(d.evidence).filter((e) => e.category === 'PROCEDURE_COMPLETED').map((e) => ({ id: e.id, sourceKind: e.sourceKind, claim: e.claim })) });
  for (const l of d.invoiceLines) {
    if (d.quotation && l.invoiceAmountMinor !== null && l.currency === d.quotation.currency && l.invoiceAmountMinor !== d.quotation.patientPayableMinor) {
      const under = l.invoiceAmountMinor < d.quotation.patientPayableMinor;
      add('INVOICE_DIFFERS_FROM_QUOTE', 'HIGH', under ? 'UNDERREPORTED_INVOICE' : 'UNEXPLAINED_DISCREPANCY', { statementId: l.statementId, invoiceRef: l.invoiceRef, invoiceAmountMinor: l.invoiceAmountMinor, acceptedMinor: d.quotation.patientPayableMinor }, null, `INVOICE_DIFFERS_FROM_QUOTE:${l.statementId}`);
    }
  }
  const agencyDone = liveEvidence(d.evidence).filter((e) => e.category === 'AGENCY_SERVICE_FULFILLED' && e.claim === 'OCCURRED');
  if (agencyDone.length && !d.fees.some((f) => f.state === 'COLLECTED') && !d.invoiceLines.length) add('AGENCY_COMPLETION_UNSETTLED', 'HIGH', 'MISSING_PAYMENT_ALLOCATION', { evidenceIds: agencyDone.map((e) => e.id) });
  for (const f of d.fees) {
    if (f.dueAt && f.dueAt < d.now && ['INVOICED', 'PENDING_APPROVAL'].includes(f.state) && f.collectedMinor < f.amountMinor) {
      add('OVERDUE_OBLIGATION', 'HIGH', 'DELAYED_SETTLEMENT', { feeId: f.id, dueAt: f.dueAt.toISOString() }, { amountMinor: f.amountMinor - f.collectedMinor, currency: f.currency }, `OVERDUE_OBLIGATION:${f.id}`);
    }
  }
  if (d.facilityChangedAfterAttribution) add('FACILITY_CHANGED', 'HIGH', 'UNEXPLAINED_DISCREPANCY', {});
  if (d.disputedAttributionCount >= 2) add('REPEATED_ATTRIBUTION_DISPUTES', 'ANALYTICAL', 'DISPUTED_ENTITLEMENT', { count: d.disputedAttributionCount });
  return out;
}

// ── Leakage measurement ──────────────────────────────────────────────────

export interface MeasureInput {
  currency: string;
  fees: Array<{ state: string; amountMinor: number; collectedMinor: number; dueAt: Date | null }>;
  alerts: Array<{ status: string; exposureMinor: number | null; category: string }>;
  recoveries: Array<{ recoveredMinor: number; costMinor: number | null }>;
  coveredCases: number;
  observableCases: number;
  statementsExpected: number;
  statementsReceived: number;
  now: Date;
}
/** Below this share of observable cases a leakage percentage would mislead, so none is stated. A measurement-quality floor, not a commercial rate. */
export const MIN_COVERAGE_BPS = 8_000;

export function leakageMetrics(i: MeasureInput) {
  const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
  const eligible = i.fees.filter((f) => !['REVERSED', 'WAIVED'].includes(f.state));
  const eligibleMinor = sum(eligible, (f) => f.amountMinor);
  const confirmed = i.alerts.filter((a) => a.status === 'CONFIRMED');
  const suspected = i.alerts.filter((a) => a.status === 'SUSPECTED' || a.status === 'UNDER_REVIEW');
  const confirmedMinor = sum(confirmed, (a) => a.exposureMinor ?? 0);
  const coverageBps = i.coveredCases ? Math.floor((i.observableCases * 10_000) / i.coveredCases) : null;
  const rateable = coverageBps !== null && coverageBps >= MIN_COVERAGE_BPS && eligibleMinor > 0;
  const recovered = sum(i.recoveries, (r) => r.recoveredMinor);
  const costKnown = i.recoveries.every((r) => r.costMinor !== null);
  return {
    currency: i.currency,
    eligibleFeeMinor: eligibleMinor,
    invoicedMinor: sum(i.fees.filter((f) => ['INVOICED', 'COLLECTED', 'DISPUTED'].includes(f.state)), (f) => f.amountMinor),
    collectedMinor: sum(i.fees, (f) => f.collectedMinor),
    outstandingMinor: sum(i.fees.filter((f) => f.state === 'INVOICED'), (f) => f.amountMinor - f.collectedMinor),
    overdueMinor: sum(i.fees.filter((f) => f.state === 'INVOICED' && f.dueAt && f.dueAt < i.now), (f) => f.amountMinor - f.collectedMinor),
    disputedMinor: sum(i.fees.filter((f) => f.state === 'DISPUTED'), (f) => f.amountMinor - f.collectedMinor),
    unreconciledEligibleMinor: sum(i.fees.filter((f) => ['ELIGIBLE', 'PENDING_APPROVAL'].includes(f.state)), (f) => f.amountMinor),
    confirmedLeakageMinor: confirmedMinor,
    suspectedLeakageMinor: sum(suspected, (a) => a.exposureMinor ?? 0),
    suspectedWithUnknownAmount: suspected.filter((a) => a.exposureMinor === null).length,
    recoveredMinor: recovered,
    recoveryCostMinor: costKnown ? sum(i.recoveries, (r) => r.costMinor ?? 0) : null,
    netRecoveryMinor: costKnown ? recovered - sum(i.recoveries, (r) => r.costMinor ?? 0) : null,
    evidenceCoverageBps: coverageBps,
    reportingCompletenessBps: i.statementsExpected ? Math.floor((Math.min(i.statementsReceived, i.statementsExpected) * 10_000) / i.statementsExpected) : null,
    confirmedLeakageRateBps: rateable ? Math.floor((confirmedMinor * 10_000) / eligibleMinor) : null,
    denominator: 'eligible fee value (excluding reversed and waived) of covered cases in the period',
    limitations: [
      ...(rateable ? [] : ['LEAKAGE_RATE_NOT_STATED_COVERAGE_TOO_LOW']),
      'OFF_PLATFORM_ACTIVITY_NOT_OBSERVABLE',
    ],
  };
}

// ── Partner risk indicators (prioritise review; never a penalty) ─────────

export interface RiskInput { cases: number; casesWithEvidence: number; statementsExpected: number; statementsReceived: number; overdueObligations: number; confirmedDiscrepancies: number; openDisputes: number; resolvedDisputes: number; corrections: number; minSample: number }
export function partnerRisk(i: RiskInput) {
  const ratio = (a: number, b: number) => (b ? Math.floor((a * 10_000) / b) : null);
  return {
    sample: i.cases,
    confidence: i.cases >= i.minSample ? 'SUFFICIENT_SAMPLE' : 'INSUFFICIENT_SAMPLE',
    reportingCompletenessBps: ratio(i.statementsReceived, i.statementsExpected),
    evidenceCoverageBps: ratio(i.casesWithEvidence, i.cases),
    overdueObligations: i.overdueObligations,
    confirmedDiscrepancies: i.confirmedDiscrepancies,
    openDisputes: i.openDisputes,
    resolvedDisputes: i.resolvedDisputes,
    historicalCorrections: i.corrections,
    automaticPenalty: false as const,
  };
}

// ── Agency unit economics and twin ───────────────────────────────────────

export const COST_KINDS = ['SURGEON', 'HOSPITAL', 'ACCOMMODATION', 'TRANSPORT', 'COORDINATOR_LABOUR', 'PAYMENT_PROCESSING', 'REFUND', 'MARKETPLACE_FEE', 'MARKETING', 'OTHER'] as const;
export const DIRECT_COST_KINDS_EXPECTED = ['SURGEON', 'HOSPITAL', 'ACCOMMODATION', 'TRANSPORT', 'COORDINATOR_LABOUR'] as const;

export function caseEconomics(i: { caseId: string; currency: string; grossPackageMinor: number | null; agencyRevenueMinor: number | null; costs: Array<{ kind: string; amountMinor: number; basis: string; currency: string; sourceRef: string }>; expectedKinds?: readonly string[] }) {
  const costs = i.costs.filter((c) => c.currency === i.currency);
  // an ACTUAL replaces every ESTIMATE of the same kind: no double counting
  const actualKinds = new Set(costs.filter((c) => c.basis === 'ACTUAL').map((c) => c.kind));
  const used = costs.filter((c) => c.basis === 'ACTUAL' || !actualKinds.has(c.kind));
  const expected = i.expectedKinds ?? DIRECT_COST_KINDS_EXPECTED;
  const have = new Set(used.map((c) => c.kind));
  const unknownKinds = expected.filter((k) => !have.has(k));
  const costMinor = used.reduce((a, c) => a + c.amountMinor, 0);
  const complete = !unknownKinds.length && costs.length === i.costs.length;
  return {
    caseId: i.caseId,
    currency: i.currency,
    grossPackageMinor: i.grossPackageMinor,
    agencyRevenueMinor: i.agencyRevenueMinor,
    knownCostMinor: costMinor,
    unknownCostKinds: unknownKinds,
    otherCurrencyCostsExcluded: i.costs.length - costs.length,
    includesEstimates: used.some((c) => c.basis === 'ESTIMATE'),
    costCompletenessBps: expected.length ? Math.floor(((expected.length - unknownKinds.length) * 10_000) / expected.length) : 10_000,
    contributionMarginMinor: complete && i.agencyRevenueMinor !== null ? i.agencyRevenueMinor - costMinor : null,
  };
}

export interface TwinBaseline { currency: string; casesPerMonth: number; avgRevenueMinor: number; avgHotelCostMinor: number; avgTransportCostMinor: number; avgOtherVariableCostMinor: number; coordinators: number; casesPerCoordinator: number; coordinatorMonthlyCostMinor: number; fleetVehicles?: number; tripsPerVehicle?: number; avgTripsPerCase?: number }
export interface TwinChange { casesDeltaBps?: number; priceDeltaBps?: number; hotelCostDeltaBps?: number; transportCostDeltaBps?: number; coordinatorsDelta?: number; outsourcedTransportPerCaseMinor?: number }

/** A what-if on numbers the agency supplies. It is a simulation: it creates nothing and promises nothing. */
export function twinSimulate(b: TwinBaseline, ch: TwinChange) {
  const scale = (v: number, d = 0) => Math.round((v * (10_000 + d)) / 10_000);
  const run = (c: TwinChange) => {
    const demand = scale(b.casesPerMonth, c.casesDeltaBps);
    const coordinators = Math.max(0, b.coordinators + (c.coordinatorsDelta ?? 0));
    const capacity = coordinators * b.casesPerCoordinator;
    const served = Math.min(demand, capacity);
    const revenue = served * scale(b.avgRevenueMinor, c.priceDeltaBps);
    const transport = c.outsourcedTransportPerCaseMinor ?? scale(b.avgTransportCostMinor, c.transportCostDeltaBps);
    const variable = served * (scale(b.avgHotelCostMinor, c.hotelCostDeltaBps) + transport + b.avgOtherVariableCostMinor);
    const fixed = coordinators * b.coordinatorMonthlyCostMinor;
    const fleetCapacity = (b.fleetVehicles ?? 0) * (b.tripsPerVehicle ?? 0);
    return {
      demandCases: demand, servedCases: served, unservedCases: demand - served, coordinatorCapacity: capacity,
      fleetUtilisationBps: fleetCapacity && c.outsourcedTransportPerCaseMinor === undefined ? Math.floor((served * (b.avgTripsPerCase ?? 0) * 10_000) / fleetCapacity) : null,
      revenueMinor: revenue, variableCostMinor: variable, coordinatorCostMinor: fixed, contributionMinor: revenue - variable - fixed,
    };
  };
  const baseline = run({});
  const scenario = run(ch);
  return { basis: 'SIMULATION' as const, currency: b.currency, baseline, scenario, contributionDeltaMinor: scenario.contributionMinor - baseline.contributionMinor };
}

// ── Layer 9: partner-level patterns, detector quality, supplier prices ──────
export interface PatternInput {
  cases: Array<{ id: string; createdAt: Date; cancelled: boolean; accepted: boolean }>;
  statements: Array<{ id: string; periodEnd: Date; createdAt: Date; differing: number }>;
  fees: Array<{ id: string; state: string }>;
  now: Date;
}
/** Review thresholds only: crossing one asks a person to look, it never establishes wrongdoing or changes money. */
export const PATTERN_THRESHOLDS = { minSample: 20, cancellationBps: 3000, conversionDropBps: 2000, lateReportDays: 30, repeatCount: 3, adjustmentBps: 2000, windowDays: 90 };
export function partnerPatterns(i: PatternInput, t: typeof PATTERN_THRESHOLDS = PATTERN_THRESHOLDS) {
  const out: Array<{ pattern: string; status: 'REVIEW' | 'NORMAL' | 'SAMPLE_TOO_SMALL'; count: number; sample: number; evidence: string[] }> = [];
  const add = (pattern: string, hit: boolean, count: number, sample: number, minimum: number, evidence: string[]) =>
    out.push({ pattern, status: sample < minimum ? 'SAMPLE_TOO_SMALL' : hit ? 'REVIEW' : 'NORMAL', count, sample, evidence: hit && sample >= minimum ? evidence : [] });
  const bps = (n: number, d: number) => (d ? Math.floor((n * 10_000) / d) : 0);

  const cancelled = i.cases.filter((c) => c.cancelled);
  add('UNUSUAL_CANCELLATIONS', bps(cancelled.length, i.cases.length) > t.cancellationBps, cancelled.length, i.cases.length, t.minSample, cancelled.map((c) => `case:${c.id}`));

  const window = (from: number, to: number) => i.cases.filter((c) => { const age = (i.now.getTime() - c.createdAt.getTime()) / 86_400_000; return age >= from && age < to; });
  const recent = window(0, t.windowDays), before = window(t.windowDays, 2 * t.windowDays);
  const rate = (xs: typeof recent) => bps(xs.filter((c) => c.accepted).length, xs.length);
  add('CONVERSION_CHANGE', rate(before) - rate(recent) > t.conversionDropBps, recent.filter((c) => c.accepted).length, Math.min(recent.length, before.length), t.minSample, recent.filter((c) => !c.accepted).map((c) => `case:${c.id}`));

  const late = i.statements.filter((s) => s.createdAt.getTime() - s.periodEnd.getTime() > t.lateReportDays * 86_400_000);
  add('REPEATED_LATE_REPORTING', late.length >= t.repeatCount, late.length, i.statements.length, t.repeatCount, late.map((s) => `statement:${s.id}`));
  const differing = i.statements.filter((s) => s.differing > 0);
  add('REPEATED_FINANCIAL_DISCREPANCIES', differing.length >= t.repeatCount, differing.length, i.statements.length, t.repeatCount, differing.map((s) => `statement:${s.id}`));
  const adjusted = i.fees.filter((f) => ['WAIVED', 'REVERSED', 'WRITTEN_OFF'].includes(f.state));
  add('ABNORMAL_ADJUSTMENT_FREQUENCY', bps(adjusted.length, i.fees.length) > t.adjustmentBps, adjusted.length, i.fees.length, t.minSample, adjusted.map((f) => `fee:${f.id}`));
  return out;
}

/**
 * Measured quality of the detectors from human decisions: precision = confirmed / (confirmed + rejected) per rule.
 * Recall is NOT reported: leakage nobody found cannot be counted.
 */
export function detectionQuality(alerts: Array<{ ruleId: string; status: string; investigationId: string | null }>) {
  const rules = new Map<string, { ruleId: string; raised: number; confirmed: number; rejected: number; pending: number; clearedByData: number }>();
  for (const a of alerts) {
    const r = rules.get(a.ruleId) ?? { ruleId: a.ruleId, raised: 0, confirmed: 0, rejected: 0, pending: 0, clearedByData: 0 };
    rules.set(a.ruleId, r);
    r.raised += 1;
    if (a.status === 'CONFIRMED') r.confirmed += 1;
    else if (a.status === 'SUSPECTED' || a.status === 'UNDER_REVIEW') r.pending += 1;
    else if (a.investigationId) r.rejected += 1;
    else r.clearedByData += 1; // closed by a rescan, no human judged it
  }
  return [...rules.values()].sort((a, b) => a.ruleId.localeCompare(b.ruleId)).map((r) => ({ ...r, precisionBps: r.confirmed + r.rejected ? Math.floor((r.confirmed * 10_000) / (r.confirmed + r.rejected)) : null }));
}

/** Unit prices that went up between the two latest versions of a supplier's contract. */
export function supplierPriceIncreases(contracts: Array<{ supplierId: string; version: number; ratesJson: unknown }>) {
  const out: Array<{ supplierId: string; key: string; fromMinor: number; toMinor: number; currency: string; version: number }> = [];
  const by = new Map<string, typeof contracts>();
  for (const c of contracts) by.set(c.supplierId, [...(by.get(c.supplierId) ?? []), c]);
  for (const [supplierId, rows] of by) {
    const [latest, previous] = [...rows].sort((a, b) => b.version - a.version);
    if (!latest || !previous) continue;
    type Rate = { key: string; unitPriceMinor: number; currency: string };
    const old = new Map(((previous.ratesJson ?? []) as Rate[]).map((r) => [`${r.key}:${r.currency}`, r.unitPriceMinor]));
    for (const r of (latest.ratesJson ?? []) as Rate[]) {
      const was = old.get(`${r.key}:${r.currency}`);
      if (was !== undefined && r.unitPriceMinor > was) out.push({ supplierId, key: r.key, fromMinor: was, toMinor: r.unitPriceMinor, currency: r.currency, version: latest.version });
    }
  }
  return out;
}

// ── §74: advisor (suggestions only) ─────────────────────────────────────────
/** The authorised next step per rule. Each is a request a person makes; none moves money or restricts anyone. */
export const ADVISOR_STEPS: Record<string, string> = {
  COMPLETION_WITHOUT_FEE: 'REVIEW_AGREEMENT_AND_POST_FEE', FEE_RECALCULATION_MISMATCH: 'RECALCULATE_AND_PROPOSE_ADJUSTMENT', MISSING_PARTNER_REPORT: 'REQUEST_PARTNER_STATEMENT',
  DUPLICATE_POSTING: 'PROPOSE_REVERSAL_OF_DUPLICATE', PAYMENT_CONFLICT: 'RECONCILE_PAYMENT_RECORDS', ACCEPTED_TERMS_ALTERED: 'ESCALATE_RECORD_INTEGRITY', ATTRIBUTION_HISTORY_GAP: 'ESCALATE_RECORD_INTEGRITY',
  MISSING_ATTRIBUTION: 'RECORD_ATTRIBUTION', CANCELLED_WITH_COMPLETION: 'REQUEST_FACILITY_CONFIRMATION', CONFLICTING_REPORTS: 'REQUEST_FACILITY_CONFIRMATION', INVOICE_DIFFERS_FROM_QUOTE: 'REQUEST_INVOICE_EXPLANATION',
  AGENCY_COMPLETION_UNSETTLED: 'REQUEST_PARTNER_STATEMENT', OVERDUE_OBLIGATION: 'FOLLOW_AGREED_COLLECTION_PROCESS', FACILITY_CHANGED: 'REQUEST_FACILITY_CHANGE_REASON', REPEATED_ATTRIBUTION_DISPUTES: 'REVIEW_ATTRIBUTION_EVIDENCE',
};
const SEVERITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, ANALYTICAL: 2 };
export function reviewQueue<T extends { severity: string; exposureMinor: number | null; detectedAt: Date }>(alerts: T[]): T[] {
  return [...alerts].sort((a, b) => (SEVERITY_RANK[a.severity] ?? 3) - (SEVERITY_RANK[b.severity] ?? 3) || (b.exposureMinor ?? 0) - (a.exposureMinor ?? 0) || a.detectedAt.getTime() - b.detectedAt.getTime());
}
/** Rules that keep coming back: where the process, not one case, is weak. */
export function recurringWeaknesses(alerts: Array<{ ruleId: string; category: string }>, minimum = 3) {
  const m = new Map<string, { ruleId: string; category: string; count: number }>();
  for (const a of alerts) { const r = m.get(a.ruleId) ?? { ruleId: a.ruleId, category: a.category, count: 0 }; r.count += 1; m.set(a.ruleId, r); }
  return [...m.values()].filter((r) => r.count >= minimum).sort((a, b) => b.count - a.count);
}
