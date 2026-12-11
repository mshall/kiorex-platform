import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o?: { body?: unknown }): R<D> };
const BASE = "/api/v1/revenue-assurance";
const seg = encodeURIComponent;

export interface RaFee { id: string; caseId: string; payerPartyRef: string; providerPartyRef: string; currency: string; amountMinor: number; collectedMinor: number; state: string }
export interface RaOverview { partyRef: string; kind: "HOSPITAL" | "AGENCY"; cases: Array<{ caseId: string; externalRef: string }>; fees: RaFee[]; disputes: Array<{ id: string; kind: string; state: string; caseId: string | null }> }
export interface RaStatementRow { id: string; periodStart: string; periodEnd: string; state: string; currency: string; closingMinor: number; rejectedLines: number }
export interface RaCommandCenter {
  leads: number; activeCases: number; conversionBps: number | null; operationalExceptions: number;
  acquisitionSources: Record<string, number>; coordinatorLoad: Record<string, number>; partnerPerformance: Record<string, number>;
  packages: Array<{ templateId: string; currency: string; cases: number; completeCases: number; marginMinor: number | null }>;
  caseEconomics: Array<{ caseId: string; currency: string; agencyRevenueMinor: number | null; knownCostMinor: number; unknownCostKinds: string[]; includesEstimates: boolean; contributionMarginMinor: number | null }>;
  money: Array<{ receivableAgeing: Record<"0_30" | "31_60" | "61_90" | "90_PLUS", number>; currency: string; grossPackageValueMinor: number; agencyRevenueMinor: number | null; feeCollectionsMinor: number; outstandingReceivablesMinor: number; platformAndPartnerFeesPayableMinor: number; contributionMarginMinor: number | null; casesWithIncompleteCosts: number; refundsMinor: number }>;
}
export interface RaAction { id: string; ruleId: string; severity: string; status: string; recommendation: string; measuredOutcome: string | null }
export interface RaJourney {
  coordinatorAssigned: boolean;
  package: { currency: string; patientPayableMinor: number; lines: Array<{ item: string; kind: string | null; quantity: number; inclusion: string }> } | null;
  travel: Array<{ id: string; kind: string; status: string; startsAt: string | null }>;
  confirmationRecorded: boolean;
  services: string[];
}

export function useRaGet<D>(path: string, enabled = true) {
  return useQuery({ queryKey: ["ra", path], enabled, queryFn: () => unwrap(raw.GET<D>(`${BASE}${path}`)) });
}

export function useRaPost<B, D = unknown>(path: (body: B) => string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: B) => unwrap(raw.POST<D>(`${BASE}${path(body)}`, { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ra"] }),
  });
}

export const raPath = {
  overview: (p: string) => `/partner/${seg(p)}/overview`,
  statements: (p: string) => `/partner/${seg(p)}/statements`,
  checkout: (p: string, fee: string) => `/partner/${seg(p)}/fees/${seg(fee)}/checkout`,
  agency: (p: string, rest: string) => `/agency/${seg(p)}/${rest}`,
  my: (caseId: string, rest: string) => `/my/cases/${seg(caseId)}/${rest}`,
};

export const money = (minor: number | null | undefined, currency: string) => (minor === null || minor === undefined ? "—" : `${(minor / 100).toFixed(2)} ${currency}`);

export interface RaTwinResult { currency: string; contributionDeltaMinor: number; baseline: RaTwinRun; scenario: RaTwinRun }
export interface RaTwinRun { servedCases: number; unservedCases: number; revenueMinor: number; variableCostMinor: number; coordinatorCostMinor: number; contributionMinor: number }
