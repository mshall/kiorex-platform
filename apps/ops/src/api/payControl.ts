import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

/**
 * Kiorly Pay WS6: the Payment Control Center reads and writes ONLY through the WS2 APIs in apps/api/src/pay (the API enforces roles, maker-checker and eligibility;
 * the console never decides either). Secret references are names; the API never returns a value and nothing here asks for one.
 */
export type Lifecycle = "REGISTERED" | "CONFIGURED" | "SANDBOX_PENDING" | "SANDBOX_VERIFIED" | "CERTIFIED" | "APPROVED" | "ACTIVE" | "DEGRADED" | "SUSPENDED" | "DRAINING" | "DISABLED" | "RETIRED";
export type PayEnv = "SIMULATED" | "SANDBOX" | "LIVE";
export type MethodFamily = "card" | "wallet" | "cash_reference" | "bank_transfer" | "qr" | "bnpl" | "pos";
export const CAPABILITY_LAYERS = ["implemented", "documented", "countryAvailable", "merchantEnabled", "contractApproved", "sandboxVerified", "productionApproved", "operational"] as const;
export type CapabilityLayer = (typeof CAPABILITY_LAYERS)[number];
export interface CapabilityGrant { capability: string; methods: MethodFamily[]; layers: Record<CapabilityLayer, boolean> }
export interface ProviderEntry { id: string; adapter: string; adapterVersion: string; displayName: string; brandingRequired?: boolean }
export interface ProviderAccount {
  id: string; providerId: string; legalEntityId: string; environment: PayEnv; lifecycle: Lifecycle; countries: string[]; currencies: string[]; operatingModels: string[]; ownership: "PLATFORM" | "MERCHANT";
  secretRefs: Record<string, string>; capabilities: CapabilityGrant[]; limits?: { minAmountMinor?: number; maxAmountMinor?: number }; cost?: { fixedMinor: number | null; percentBps: number | null };
  priority?: number; weight?: number; certifiedAt?: string; commercialApprovedAt?: string; activatedAt?: string; retiredAt?: string;
}
export interface MerchantLink { providerAccountId: string; providerMerchantRef?: string; status: "ACTIVE" | "SUSPENDED"; methods?: MethodFamily[] }
export interface Merchant {
  id: string; tenantRef: string; product: string; country: string; legalEntityId?: string; operatingModel: string; status: "ONBOARDING" | "ACTIVE" | "SUSPENDED" | "CLOSED";
  kybStatus: string; riskClass?: "LOW" | "MEDIUM" | "HIGH"; accounts: MerchantLink[];
  onboarding?: { providerOnboarding?: Array<{ providerAccountId: string; state: string }>; restrictions?: string[]; approvedAt?: string };
}
export interface CountryProfile { country: string; currencies: string[]; defaultCurrency: string; settlementCurrencies: string[]; methods: MethodFamily[]; timeZone: string; legalEntityIds: string[]; refundWindowDays: number; platformLegalEntityId?: string; dataResidency?: string; localAcquiringRequired?: boolean }
export interface LegalEntity { id: string; name: string; nameAr?: string; country: string }
export interface RoutingRule { id: string; match: { country?: string; currency?: string; method?: MethodFamily; product?: string; merchantId?: string }; strategy?: string; order?: string[]; weights?: Record<string, number>; canary?: { providerAccountId: string; percent: number } }
export interface RoutingPolicy { label: string; defaultStrategy: string; rules: RoutingRule[]; shadowStrategy?: string; minSuccessSamples?: number }
export interface ControlPlaneDoc { schemaVersion: 1; legalEntities: LegalEntity[]; providers: ProviderEntry[]; providerAccounts: ProviderAccount[]; merchants: Merchant[]; countryProfiles: CountryProfile[]; routing: RoutingPolicy; overrides: unknown[]; restrictions: Array<{ scope: Record<string, string>; denyProviderAccountIds?: string[]; denyMethods?: string[]; reason: string }>; productCallbacks?: Array<{ product: string; url: string; secretRef: string }> }
export interface KillSwitch { id: string; target: string; reason: string; activatedBy: string; activatedAt: string; liftRequestedBy?: string | null; liftRequestedAt?: string | null }
export interface InForce { doc: ControlPlaneDoc; version: number; versionId: string | null; source: "ACTIVE" | "PROPOSED_DEFAULT" | "LAST_KNOWN_GOOD"; adapters: Array<{ adapter: string; version: string } | string>; killSwitches: KillSwitch[] }
export interface PaymentContext { product: string; tenantRef: string; merchantId?: string; country: string; currency: string; amountMinor: number; method: MethodFamily; environment: PayEnv; bucketKey: string }
export interface DryRun { valid: boolean; errors: string[]; currentVersion: number; lifecycle: Array<{ id: string; from: string | null; to: string }>; simulated: number; changed: number; newlyRejected: number; samples: Array<{ ctx: Record<string, unknown>; current: string | null; proposed: string | null; changed: boolean; proposedRejection: string | null }> }
export interface Decision { id: string; paymentId?: string | null; mode: string; configVersion: number; policyLabel: string; ruleId?: string | null; strategy: string; canary: boolean; override: boolean; chosen: string | null; ordered: string[]; candidates: Array<{ providerAccountId: string; eligible: boolean; reasons: string[]; score?: number; rank?: number }>; context: Record<string, unknown>; createdAt: string }
export interface Attempt { id: string; paymentId: string; seq: number; operation: string; providerAccountId: string; environment: string; amountMinor: number; currency: string; state: string; failureClass?: string | null; failureCode?: string | null; startedAt: string; finishedAt?: string | null; resolvedBy?: string | null; configVersion: number; routingDecisionId?: string | null }
export interface Metrics { at: string; attemptsLastHour: Array<{ providerAccountId: string; state: string; failureClass: string; count: number }>; noRouteLastHour: number; unknownAttempts: number; oldestUnknownAgeSec: number; webhookInbox: Record<string, number>; killSwitchesActive: number; ledgerImbalanceMinor: Record<string, number>; oldestPayoutInTransitAgeSec: number; disputesEvidenceDueSoon: number; refundsRequestedOver24h: number; routingDecisionsLastHour: Array<{ strategy: string; mode: string; count: number }> }
export interface ConfigVersion { id: string; kind: string; version: number; status: string; createdBy?: string; approvedBy?: string | null; reason?: string | null; ticket?: string | null; effectiveFrom?: string | null; createdAt: string; submittedAt?: string | null }
export interface ConfigDiff { id: string; version: number; against: { id: string; version: number; status: string } | null; againstIsDefault: boolean; changes: Array<{ path: string; kind: "added" | "removed" | "changed"; before?: unknown; after?: unknown }> }

const KIND = "PAY_CONTROL_PLANE";
const usePcc = <T,>(key: unknown[], path: string, enabled = true) => useQuery({ queryKey: ["pcc", ...key], queryFn: () => rawApi<T>("GET", path), retry: false, staleTime: 15_000, refetchOnWindowFocus: false, enabled });

export const useInForce = () => usePcc<InForce>(["in-force"], "/admin/payments/control-plane");
export const useMetrics = () => usePcc<Metrics>(["metrics"], "/admin/payments/metrics");
/** WS2 91b0efce (4 Dec 2026). successRate is a FRACTION (0..1), null when nothing was counted. */
export interface Rate { total: number; succeeded: number; failed: number; successRate: number | null }
export interface Summary {
  days: number; since: string; volume: Array<{ currency: string; capturedMinor: number; intents: number }>; intentsByStatus: Record<string, number>;
  byProviderAccount: Array<Rate & { providerAccountId: string }>; byMethod: Array<Rate & { method: string }>; byMerchant: Array<Rate & { merchantId: string }>; byCountry: Array<Rate & { country: string }>;
  attemptsByAccount: Array<{ providerAccountId: string; state: string; count: number }>; refunds: Array<{ status: string; count: number; amountMinor: number }>; disputes: Array<{ state: string; count: number; amountMinor: number }>;
  commissions: Array<{ currency: string; netMinor: number }>; payouts: Array<{ status: string; count: number; amountMinor: number }>; reconciliation: { lastRunAt: string; status: string; openExceptions: number } | null;
}
export interface Page<T> { items: T[]; nextCursor?: string | null }
export interface TxItem { id: string; amountMinor: number; refundedMinor?: number; currency: string; status: string; state: string; providerAccountId?: string | null; merchantId?: string | null; method?: string | null; purpose?: string | null; product?: string | null; country?: string | null; createdAt: string }
export interface TxDetail {
  payment: TxItem & { psp?: string | null; captureMode?: string | null; configVersion?: number | null; capturedAt?: string | null; disputeState?: string | null; cardBrand?: string | null; cardLast4?: string | null; operatingModel?: string | null };
  attempts: Array<{ seq: number; operation: string; providerAccountId: string; state: string; failureClass?: string | null; failureCode?: string | null; startedAt: string; resolvedBy?: string | null }>;
  decisions: Decision[]; refunds: Array<{ id: string; amountMinor: number; status: string; createdAt: string; failureCode?: string | null }>;
  disputes: Array<{ id: string; state: string; amountMinor: number; reasonCode?: string | null; evidenceDueAt?: string | null; liability?: string | null }>;
  ledger: Array<{ id: string; key: string; kind: string; createdAt: string; postings: Array<{ account: string; debitMinor: number; creditMinor: number; currency: string }> }>;
}
export interface Credential { name: string; ref: string; store?: string; state: "SET" | "MISSING" | "EXPIRED" | "REFUSED" | "NO_STORE" | "ERROR" | "INVALID"; resolved: boolean; versionId?: string }
export const useSummary = (days: number) => usePcc<Summary>(["summary", days], `/admin/payments/control-center/summary?days=${days}`);
export const usePaymentsDashboard = () => usePcc<{ intents: Array<{ status: string; _count: number; _sum: { amountMinor: number | null } }>; refunds: Array<{ status: string; _count: number; _sum: { amountMinor: number | null } }>; payouts: Array<Record<string, unknown>>; reconciliationRuns: Array<Record<string, unknown>>; disputes: Array<{ state: string; count: number; amountMinor: number }> }>(["pay-dash"], "/admin/payments/dashboard");
export const useDecisions = (paymentId?: string) => usePcc<Decision[]>(["decisions", paymentId ?? ""], `/admin/payments/control-plane/decisions${paymentId ? `?paymentId=${encodeURIComponent(paymentId)}` : ""}`);
export const useAttempts = (state?: string) => usePcc<Attempt[]>(["attempts", state ?? ""], `/admin/payments/control-plane/attempts${state ? `?state=${encodeURIComponent(state)}` : ""}`);
export const useRetirement = (id: string | null) => usePcc<{ blockers: Record<string, number>; clear: boolean }>(["retirement", id ?? ""], `/admin/payments/control-plane/accounts/${encodeURIComponent(id ?? "")}/retirement`, !!id);
export const useCredentials = (id: string | null) => usePcc<{ providerAccountId: string; checkedAt: string; credentials: Credential[] }>(["creds", id ?? ""], `/admin/payments/control-plane/accounts/${encodeURIComponent(id ?? "")}/credentials`, !!id);
export const useTransactions = (qs: string) => usePcc<Page<TxItem>>(["tx", qs], `/admin/payments/transactions${qs ? `?${qs}` : ""}`);
export const useTransaction = (id: string | null) => usePcc<TxDetail>(["tx1", id ?? ""], `/admin/payments/transactions/${encodeURIComponent(id ?? "")}`, !!id);
export const useRefunds = (qs = "") => usePcc<Page<Record<string, unknown>>>(["refunds", qs], `/admin/payments/refunds${qs ? `?${qs}` : ""}`);
export const usePayouts = (qs = "") => usePcc<Page<Record<string, unknown>>>(["payouts", qs], `/admin/payments/payouts${qs ? `?${qs}` : ""}`);
export const useDisputes = () => usePcc<Array<Record<string, unknown>>>(["disputes"], "/admin/payments/disputes");
export const useDisputesDue = () => usePcc<Array<Record<string, unknown>>>(["disputes-due"], "/admin/payments/disputes-due?days=7");
export const useSettlementFiles = () => usePcc<Array<Record<string, unknown>>>(["settlement-files"], "/admin/payments/settlement/files");
export const useReconRuns = () => usePcc<Array<Record<string, unknown>>>(["recon-runs"], "/admin/reconciliation/runs");
export const useReconExceptions = () => usePcc<{ items: Array<{ runId: string; kind: string; at: string; type: string; ref: string; psp: string | null }> }>(["recon-exc"], "/admin/payments/reconciliation/exceptions?runs=5");
export const useInbox = (state?: string) => usePcc<Array<Record<string, unknown>>>(["inbox", state ?? ""], `/admin/payments/webhook-inbox${state ? `?state=${state}` : ""}`);
export const useStatements = () => usePcc<Array<Record<string, unknown>>>(["statements"], "/admin/fee-statements");
export const useVersions = () => usePcc<ConfigVersion[]>(["versions"], `/ops/growth/config?kind=${KIND}`);
export const useDiff = (id: string | null) => usePcc<ConfigDiff>(["diff", id ?? ""], `/ops/growth/config/${encodeURIComponent(id ?? "")}/diff`, !!id);
export const useVersion = (id: string | null) => usePcc<ConfigVersion & { audit: Array<{ action: string; actor: string; createdAt: string }> }>(["version", id ?? ""], `/ops/growth/config/${encodeURIComponent(id ?? "")}`, !!id);

export function usePccActions() {
  const qc = useQueryClient(); const done = () => void qc.invalidateQueries({ queryKey: ["pcc"] });
  return {
    dryRun: useMutation({ mutationFn: (b: { doc: ControlPlaneDoc; contexts?: PaymentContext[] }) => rawApi<DryRun>("POST", "/admin/payments/control-plane/dry-run", b) }),
    propose: useMutation({ mutationFn: (b: { doc: ControlPlaneDoc; reason: string; ticket?: string; effectiveFrom?: string }) => rawApi<ConfigVersion>("POST", "/admin/payments/control-plane/proposals", b), onSuccess: done }),
    approve: useMutation({ mutationFn: (id: string) => rawApi<ConfigVersion>("POST", `/admin/payments/control-plane/proposals/${encodeURIComponent(id)}/approve`), onSuccess: done }),
    reject: useMutation({ mutationFn: (b: { id: string; reason: string }) => rawApi<ConfigVersion>("POST", `/ops/growth/config/${encodeURIComponent(b.id)}/reject`, { reason: b.reason }), onSuccess: done }),
    rollback: useMutation({ mutationFn: (b: { toVersion: number; reason: string; ticket?: string }) => rawApi<ConfigVersion>("POST", "/ops/growth/config/rollback", { kind: KIND, scope: "GLOBAL", scopeId: "", ...b }), onSuccess: done }),
    kill: useMutation({ mutationFn: (b: { target: string; reason: string }) => rawApi<KillSwitch>("POST", "/admin/payments/control-plane/kill-switches", b), onSuccess: done }),
    requestLift: useMutation({ mutationFn: (id: string) => rawApi<KillSwitch>("POST", `/admin/payments/control-plane/kill-switches/${encodeURIComponent(id)}/request-lift`), onSuccess: done }),
    lift: useMutation({ mutationFn: (id: string) => rawApi<KillSwitch>("POST", `/admin/payments/control-plane/kill-switches/${encodeURIComponent(id)}/lift`), onSuccess: done }),
    resolveUnknown: useMutation({ mutationFn: () => rawApi<Record<string, unknown>>("POST", "/admin/payments/control-plane/resolve-unknown"), onSuccess: done }),
    replay: useMutation({ mutationFn: (b: { id: string; reason: string }) => rawApi<Record<string, unknown>>("POST", `/admin/payments/webhook-inbox/${encodeURIComponent(b.id)}/replay`, { reason: b.reason }), onSuccess: done }),
  };
}
