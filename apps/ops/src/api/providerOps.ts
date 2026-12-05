import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

/**
 * OB-15 Provider Operations Center, OB-21 provisioning and Mode D enterprise onboarding. The console reads and writes only through apps/api
 * provider-ops and provider-provisioning; the API decides roles, maker-checker, SLA and routing. Ids and codes only: nothing here carries a document.
 */
export interface QueueDef { queue: string; skill: string; priority: string; slaMinutes?: number; blocking: boolean; requiredAction: string; actions: string[]; signal: boolean; checkerActions: string[] }
export interface Catalogue { queues: QueueDef[]; skills: string[]; statuses: string[]; actions: string[]; messageTemplates: string[]; signalQueues: string[] }
export interface QueueCount { queue: string; skill: string; open: number; breached: number; escalated: number; unassigned: number; awaitingApproval: number; waitingProvider: number }
export interface Summary { enabled: boolean; totals: { open: number; breached: number; escalated: number; unassigned: number; mine: number; awaitingApproval: number }; queues: QueueCount[] }
export interface Sla { dueAt: string; paused: boolean; breached: boolean; breachedAt: string | null; minutesLeft: number | null }
export interface Case {
  id: string; applicationId: string | null; orgRef: string; market: string; queue: string; subjectKey: string; reasonCodes: string[]; requiredAction: string; evidenceRefs: string[];
  riskTier: string; priority: string; skill: string; status: string; assignee: string | null; source: string; blocking: boolean; sla: Sla; escalationLevel: number;
  proposal: { action: string; params: Record<string, unknown>; by: string; at: string } | null; resolution: Record<string, unknown> | null; revision: number; createdAt: string; updatedAt: string; resolvedAt: string | null;
}
export interface AppTask { taskKey: string; kind: string; status: string; required: boolean; evidenceRefs: string[]; verificationSource: string; dependsOn: string[]; expiresOn?: string }
export interface Application { applicationId: string; orgRef: string; market: string; status: string; verificationMode: string; verticals: string[]; organizationType: string; operatingMode: string; tasks: AppTask[]; restrictedCapabilities: string[] }
export interface Activation { risk: { tier: string; reasons: string[] }; unmetMandatory: string[]; gates: Array<{ gate: string; open: boolean; blockedBy: string[] }> }
export interface CaseDetail extends Case {
  events: Array<{ id: string; kind: string; actor: string; data: Record<string, unknown>; at: string }>;
  application: Application | null; activation: Activation | null; providerContact: boolean; related: Case[]; allowedActions: Array<{ action: string; needsChecker: boolean }>;
}
export interface Agent { sub: string; skills: string[]; active: boolean; maxOpen: number; open: number }
export interface Step { key: string; ord: number; status: string; externalRef: string | null; attempts: number; lastError: string | null; startedAt: string | null; finishedAt: string | null }
export interface Run { id: string; applicationId: string; orgRef: string; vertical: string; template: { key: string; version: number; hash: string }; status: string; attempt: number; errorCode: string | null; enterpriseId: string | null; createdAt: string; finishedAt: string | null; steps: Step[] }
export interface Template { vertical: string; version: number; note: string; hash: string; steps: Array<{ key: string; port: string; modes?: string[] }> }
export interface ProvMetrics { runsByStatus: Record<string, number>; failingSteps: Array<{ step: string; code: string; count: number }>; port: string }
export interface Enterprise { id: string; parentOrgRef: string; parentApplicationId: string; market: string; label: string | null; status: string; rosterSha256: string | null; reportHash: string | null; createdBy: string; requestedBy: string | null; approvedBy: string | null; approvedAt: string | null; createdAt: string }
export interface Unit { unitRef: string; kind: string; verticals: string[]; overrides: Record<string, unknown>; inherited: Array<{ taskKey: string; basis: string }>; applicationId: string | null; status: string; errorCode: string | null; attempts: number }
export interface EnterpriseDetail extends Enterprise { counts: Record<string, number>; units: Unit[] }
export interface Report { reportHash: string; policy: { version: string; review: string }; totals: { units: number; branches: number; professionals: number; organisations: number; reusedTasks: number }; units: Array<{ unitRef: string; kind: string; verticals: string[]; reuse: string[]; notReused: Array<{ taskKey: string; basis: string }>; status: string }> }
export interface RosterResult { units: number; errors: Array<{ row: number; unitRef: string | null; code: string; column?: string }>; sha256: string }

const usePops = <T,>(key: unknown[], path: string, enabled = true) => useQuery({ queryKey: ["pops", ...key], queryFn: () => rawApi<T>("GET", path), retry: false, staleTime: 10_000, refetchOnWindowFocus: false, enabled });
const enc = encodeURIComponent;

export const useCatalogue = () => usePops<Catalogue>(["catalogue"], "/admin/provider-ops/catalogue");
export const useSummary = () => usePops<Summary>(["summary"], "/admin/provider-ops/summary");
export const useCases = (f: Record<string, string>) => { const s = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString(); return usePops<Case[]>(["cases", s], `/admin/provider-ops/cases${s ? `?${s}` : ""}`); };
export const useCase = (id: string) => usePops<CaseDetail>(["case", id], `/admin/provider-ops/cases/${enc(id)}`, !!id);
export const useAgents = () => usePops<Agent[]>(["agents"], "/admin/provider-ops/agents");
export const useTemplates = () => usePops<Template[]>(["templates"], "/admin/provisioning/templates");
export const useProvMetrics = () => usePops<ProvMetrics>(["prov-metrics"], "/admin/provisioning/metrics");
export const useRuns = (applicationId?: string) => usePops<Run[]>(["runs", applicationId ?? ""], `/admin/provisioning/runs${applicationId ? `?applicationId=${enc(applicationId)}` : ""}`);
export const useEnterprises = () => usePops<Enterprise[]>(["enterprises"], "/admin/enterprise-onboarding");
export const useEnterprise = (id: string) => usePops<EnterpriseDetail>(["enterprise", id], `/admin/enterprise-onboarding/${enc(id)}`, !!id);
export const useReport = (id: string, enabled: boolean) => usePops<Report>(["report", id], `/admin/enterprise-onboarding/${enc(id)}/report`, !!id && enabled);

/** Every mutation refreshes the whole ops-centre cache: a resolution can clear other cases and move the application. */
export function useOpsActions() {
  const qc = useQueryClient();
  const m = <A, R>(fn: (a: A) => Promise<R>) => useMutation<R, Error, A>({ mutationFn: fn, onSuccess: () => void qc.invalidateQueries({ queryKey: ["pops"] }) }); // eslint-disable-line react-hooks/rules-of-hooks
  return {
    sync: m((a: { applicationId?: string }) => rawApi("POST", "/admin/provider-ops/sync", a)),
    sweep: m(() => rawApi("POST", "/admin/provider-ops/sweep", {})),
    claim: m((id: string) => rawApi<Case>("POST", `/admin/provider-ops/cases/${enc(id)}/claim`, {})),
    assign: m((a: { id: string; assignee?: string }) => rawApi<Case>("POST", `/admin/provider-ops/cases/${enc(a.id)}/assign`, { assignee: a.assignee || undefined })),
    note: m((a: { id: string; text: string }) => rawApi("POST", `/admin/provider-ops/cases/${enc(a.id)}/notes`, { text: a.text })),
    message: m((a: { id: string; template: string; locale: string }) => rawApi("POST", `/admin/provider-ops/cases/${enc(a.id)}/messages`, { template: a.template, locale: a.locale })),
    resolve: m((a: { id: string; action: string; params: Record<string, unknown> }) => rawApi<Case & { outcome: string }>("POST", `/admin/provider-ops/cases/${enc(a.id)}/resolve`, { action: a.action, params: a.params })),
    approve: m((id: string) => rawApi<Case>("POST", `/admin/provider-ops/cases/${enc(id)}/approve`, {})),
    rejectProposal: m((a: { id: string; reason: string }) => rawApi("POST", `/admin/provider-ops/cases/${enc(a.id)}/reject-proposal`, { reason: a.reason })),
    raise: m((a: { queue: string; applicationId?: string; orgRef?: string; subjectKey?: string; reasonCodes: string[] }) => rawApi<Case>("POST", "/admin/provider-ops/cases", a)),
    saveAgent: m((a: { sub: string; skills: string[]; maxOpen: number; active: boolean }) => rawApi("PUT", `/admin/provider-ops/agents/${enc(a.sub)}`, { skills: a.skills, maxOpen: a.maxOpen, active: a.active })),
    startProvisioning: m((id: string) => rawApi<{ status: string; runIds: string[] }>("POST", `/admin/provisioning/applications/${enc(id)}/start`, {})),
    retryProvisioning: m((id: string) => rawApi<{ status: string; runIds: string[] }>("POST", `/admin/provisioning/applications/${enc(id)}/retry`, {})),
    createEnterprise: m((a: { parentApplicationId: string; label?: string }) => rawApi<EnterpriseDetail>("POST", "/admin/enterprise-onboarding", a)),
    roster: m((a: { id: string; name: string; contentBase64: string }) => rawApi<RosterResult>("POST", `/admin/enterprise-onboarding/${enc(a.id)}/roster`, { name: a.name, contentBase64: a.contentBase64 })),
    request: m((id: string) => rawApi("POST", `/admin/enterprise-onboarding/${enc(id)}/request`, {})),
    approveEnterprise: m((a: { id: string; reportHash: string }) => rawApi("POST", `/admin/enterprise-onboarding/${enc(a.id)}/approve`, { reportHash: a.reportHash })),
    rejectEnterprise: m((a: { id: string; reason: string }) => rawApi("POST", `/admin/enterprise-onboarding/${enc(a.id)}/reject`, { reason: a.reason })),
    execute: m((id: string) => rawApi<EnterpriseDetail & { run: { ok: number; failed: number } }>("POST", `/admin/enterprise-onboarding/${enc(id)}/execute`, {})),
    provision: m((id: string) => rawApi<{ results: Array<{ unitRef: string; status: string }> }>("POST", `/admin/enterprise-onboarding/${enc(id)}/provision`, {})),
  };
}
