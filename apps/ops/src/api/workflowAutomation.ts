// V5.1 workflow automation: typed hooks over /api/v1/admin/automation (Studio, Platform Automation Center, organisation centre, runs). No patient data; aggregates and ids only.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

const B = "/admin/automation";
export interface AutoStatus { enabled: boolean; flag: string; switches: { global: boolean; tenants: string[]; products: string[]; workflows: string[] }; actions: Array<{ id: string; risk: string; maxAuthority: string; requiresApproval: boolean }>; taxBoundary: string; valueResults: string }
export interface AutoTemplate { id: string; version: number; name: { en: string; ar: string }; product: string; riskTier: string; lifecycle: string; qualification: string; requiredReviews: string[]; reviews: Array<{ role: string; by: string; at: string }>; authorId: string; workflowId: string; executableActions: string[] }
export interface AutoTemplates { counts: Record<string, unknown>; templates: AutoTemplate[] }
export interface AutoPlatform { workflows: Array<{ workflowId: string; version: number; runs: number; failed: number; failureRate: number; unknown: number }>; tenants: number; killSwitches: { global: boolean; tenants: number; products: number; workflows: number } }
export interface AutoOrg { tenant: string; active: number; waitingApproval: number; failed: number; unknownOutcome: number; completed: number; stp: { numerator: number; denominator: number; rate: number | null }; pendingApprovals: Array<{ id: string; workflowId: string; expiresAt: string }>; failures: Array<{ id: string; workflowId: string; reason: string | null }> }
export interface AutoExec { id: string; workflowId: string; workflowVersion: number; status: string; dryRun: boolean; startedBy: string; startedAt: string; cursor: string; failure: string | null; wouldHave: string[]; effects: Array<{ stepId: string; actionId: string; effectRef: string }> }

const KEY = ["automation"] as const;
export const useAutoStatus = () => useQuery({ queryKey: [...KEY, "status"], queryFn: () => rawApi<AutoStatus>("GET", `${B}/status`) });
export const useAutoTemplates = () => useQuery({ queryKey: [...KEY, "templates"], queryFn: () => rawApi<AutoTemplates>("GET", `${B}/templates`) });
export const useAutoPlatform = () => useQuery({ queryKey: [...KEY, "platform"], queryFn: () => rawApi<AutoPlatform>("GET", `${B}/platform-center`) });
export const useAutoOrg = (tenant: string) => useQuery({ queryKey: [...KEY, "org", tenant], queryFn: () => rawApi<AutoOrg>("GET", `${B}/org-center?tenant=${encodeURIComponent(tenant)}`) });
export const useAutoExecs = (tenant: string) => useQuery({ queryKey: [...KEY, "execs", tenant], queryFn: () => rawApi<AutoExec[]>("GET", `${B}/executions?tenant=${encodeURIComponent(tenant)}`) });
const useAct = <V,>(fn: (v: V) => Promise<unknown>) => { const qc = useQueryClient(); return useMutation({ mutationFn: fn, onSettled: () => { void qc.invalidateQueries({ queryKey: KEY }); } }); };
export const useAutoReview = () => useAct((v: { key: string; role: string }) => rawApi("POST", `${B}/templates/${encodeURIComponent(v.key)}/review`, { role: v.role }));
export const useAutoMove = () => useAct((v: { key: string; to: string }) => rawApi("POST", `${B}/templates/${encodeURIComponent(v.key)}/move`, { to: v.to }));
export const useAutoStart = () => useAct((v: { tenant: string; workflowId: string; eventId: string; title: string; dryRun: boolean }) => rawApi("POST", `${B}/executions`, v));
export const useAutoApprove = () => useAct((v: { tenant: string; id: string }) => rawApi("POST", `${B}/executions/${encodeURIComponent(v.id)}/approve?tenant=${encodeURIComponent(v.tenant)}`));
export const useAutoSwitch = () => useAct((v: { scope: "global" | "tenant" | "workflow"; ref?: string; paused: boolean }) => rawApi("POST", `${B}/switches`, v));
