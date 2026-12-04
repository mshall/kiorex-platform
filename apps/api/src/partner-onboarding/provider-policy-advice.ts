/**
 * E09 composition adapter: maps a partner ConnKind onto the shared
 * `@kiorex/engines` providerOnboarding pure engine (ADR-109). Advice only —
 * never approves credentials, never flips LIVE, never treats FIXTURE as production.
 */
import { providerOnboarding } from '@kiorex/engines';
import type { ConnKind } from './steps';

export type ProviderPolicyAdvice = {
  policyVersion: string;
  countryCode: string;
  vertical: providerOnboarding.VerticalKind;
  operatingMode: providerOnboarding.OperatingMode;
  organizationType: providerOnboarding.OrganizationType;
  documents: Array<{ key: string; kind: string; required: boolean }>;
  credentials: Array<{ key: string; kind: string; required: boolean; registry?: string }>;
  risk: { tier: providerOnboarding.RiskTier; reasons: string[]; forceManualReview: boolean };
  activationGates: providerOnboarding.ActivationGates;
  straightThroughEligible: boolean;
  /** Always false for fixture / simulated verification — products must not auto-activate. */
  productionVerificationRequired: true;
};

const VERTICAL: Record<ConnKind, providerOnboarding.VerticalKind> = {
  CLINIC: 'CLINIC',
  NURSE: 'NURSE',
  PHARMACY: 'PHARMACY',
  LAB: 'LAB',
  RADIOLOGY: 'RADIOLOGY',
  DENTAL: 'DENTAL',
};

function orgTypeFromReadiness(readiness: Record<string, unknown> | null | undefined): providerOnboarding.OrganizationType {
  const raw = typeof readiness?.organizationType === 'string' ? readiness.organizationType : null;
  const allowed = new Set(providerOnboarding.EGYPT_POLICY_PACK_V1.supportedOrganizationTypes);
  if (raw && allowed.has(raw as providerOnboarding.OrganizationType)) return raw as providerOnboarding.OrganizationType;
  // Mode D hint: multiple verticals without an explicit org type → MULTI_VERTICAL
  if (Array.isArray(readiness?.verticals) && (readiness!.verticals as unknown[]).length > 1) return 'MULTI_VERTICAL';
  if (readiness?.mode === 'D') return 'ENTERPRISE_GROUP';
  return 'SINGLE_BRANCH';
}

function operatingModeFromReadiness(readiness: Record<string, unknown> | null | undefined): providerOnboarding.OperatingMode {
  const raw = typeof readiness?.operatingMode === 'string' ? readiness.operatingMode : null;
  if (raw === 'KIORLY_STANDALONE' || raw === 'COMBINED' || raw === 'KIOREX_MARKETPLACE') return raw;
  // Partner intake is Mode B / C (marketplace participation). Standalone SaaS stays in product ON-04.
  return 'KIOREX_MARKETPLACE';
}

function verificationMode(readiness: Record<string, unknown> | null | undefined): providerOnboarding.VerificationMode {
  const raw = typeof readiness?.verificationMode === 'string' ? readiness.verificationMode : null;
  if (raw === 'PRODUCTION' || raw === 'SIMULATED' || raw === 'FIXTURE') return raw;
  // Intake without an explicit production attestation stays fixture — never straight-through.
  return 'FIXTURE';
}

function riskSignals(readiness: Record<string, unknown> | null | undefined): string[] {
  const s = readiness?.riskSignals;
  if (!Array.isArray(s)) return [];
  return s.filter((x): x is string => typeof x === 'string').slice(0, 20);
}

/** Build policy/risk/activation advice for ops and partner status views. */
export function adviceForConnection(input: {
  kind: ConnKind;
  market?: string | null;
  readiness?: Record<string, unknown> | null;
}): ProviderPolicyAdvice {
  const pack = providerOnboarding.EGYPT_POLICY_PACK_V1;
  const vertical = VERTICAL[input.kind];
  const organizationType = orgTypeFromReadiness(input.readiness);
  const operatingMode = operatingModeFromReadiness(input.readiness);
  const req = providerOnboarding.requirementsFor(pack, { verticals: [vertical], organizationType, operatingMode });
  const draft = providerOnboarding.seedRequiredTasks(
    {
      applicationId: 'advice',
      countryCode: (input.market ?? 'EG').toUpperCase().slice(0, 2) || 'EG',
      verticals: [vertical],
      organizationType,
      operatingMode,
      status: 'SUBMITTED',
      verificationMode: verificationMode(input.readiness),
      tasks: {},
      riskSignals: riskSignals(input.readiness),
      ocrConfidenceMin: typeof input.readiness?.ocrConfidenceMin === 'number' ? input.readiness.ocrConfidenceMin : undefined,
      duplicateScore: typeof input.readiness?.duplicateScore === 'number' ? input.readiness.duplicateScore : undefined,
      agreementsSigned: Boolean(input.readiness?.termsAcceptedAt || input.readiness?.agreementsSigned),
      subscriptionReady: Boolean(input.readiness?.subscriptionReady),
      payReady: Boolean(input.readiness?.payReady),
      workspaceProvisioned: Boolean(input.readiness?.workspaceProvisioned),
      marketplaceEligible: Boolean(input.readiness?.marketplaceEligible ?? true),
      policyVersion: pack.version,
    },
    pack,
  );
  const risk = providerOnboarding.assessRisk(draft, pack);
  const activationGates = providerOnboarding.activationGates(draft, risk);
  return {
    policyVersion: pack.version,
    countryCode: pack.countryCode,
    vertical,
    operatingMode,
    organizationType,
    documents: req.documents.map((d) => ({ key: d.key, kind: d.kind, required: d.required })),
    credentials: req.credentials.map((c) => ({ key: c.key, kind: c.kind, required: c.required, ...(c.registry ? { registry: c.registry } : {}) })),
    risk,
    activationGates,
    straightThroughEligible: providerOnboarding.straightThroughEligible(draft, pack),
    productionVerificationRequired: true,
  };
}

/**
 * Mode D: enterprise / multi-vertical policy advice.
 * Merges required documents+credentials across verticals; still FIXTURE — never production-approves.
 */
export function enterprisePolicyAdvice(input: {
  verticals: ConnKind[];
  organizationType?: string;
  operatingMode?: string;
}): ProviderPolicyAdvice & {
  verticals: ConnKind[];
  mode: 'D';
  decisionRequired: true;
  providerPassportShare: ReturnType<typeof providerOnboarding.providerPassportShareEligibility>;
} {
  const kinds = (input.verticals?.length ? input.verticals : ['CLINIC']) as ConnKind[];
  const primary = kinds[0]!;
  const base = adviceForConnection({
    kind: primary,
    market: 'EG',
    readiness: {
      organizationType: input.organizationType,
      operatingMode: input.operatingMode ?? 'COMBINED',
      verificationMode: 'FIXTURE',
      verticals: kinds,
      mode: 'D',
    },
  });
  const passport = providerOnboarding.providerPassportShareEligibility();
  if (kinds.length <= 1) {
    return { ...base, verticals: kinds, mode: 'D', decisionRequired: true, providerPassportShare: passport };
  }
  const pack = providerOnboarding.EGYPT_POLICY_PACK_V1;
  const docs = new Map<string, { key: string; kind: string; required: boolean }>();
  const creds = new Map<string, { key: string; kind: string; required: boolean; registry?: string }>();
  for (const k of kinds) {
    const v = VERTICAL[k];
    const req = providerOnboarding.requirementsFor(pack, {
      verticals: [v],
      organizationType: base.organizationType,
      operatingMode: base.operatingMode,
    });
    for (const d of req.documents) docs.set(d.key, { key: d.key, kind: d.kind, required: d.required });
    for (const c of req.credentials) creds.set(c.key, { key: c.key, kind: c.kind, required: c.required, ...(c.registry ? { registry: c.registry } : {}) });
  }
  return {
    ...base,
    documents: [...docs.values()],
    credentials: [...creds.values()],
    verticals: kinds,
    mode: 'D',
    decisionRequired: true,
    providerPassportShare: passport,
  };
}
