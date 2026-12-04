import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

/** OB-19 funnel KPIs and OB-36 provider success (aggregates; small cells come back suppressed). */
export interface Dist { n: number; medianHours: number | null; p90Hours: number | null; suppressed: boolean }
export interface Kpis {
  started: number; completed: number; abandoned: number; activated: number; rejected: number; completionRatePct: number | null; abandonmentRatePct: number | null;
  timeToRegister: Dist; timeToVerify: Dist; timeToActivate: Dist; timeToFirstValue: Dist;
  straightThroughRatePct: number | null; manualInterventionRatePct: number | null; manualReviewMinutes: { total: number; perManualApplication: number | null; humanDecisions: number };
  verificationFailures: number; provisioning: { entered: number; succeeded: number; inFlight: number; successRatePct: number | null };
  marketplaceConversion: { eligible: number; converted: number; ratePct: number | null }; renewal: { lapsed: number; renewed: number; completionRatePct: number | null }; staffActivation: null;
}
export interface SegmentRow { key: string; n: number | null; suppressed: boolean; kpis: Kpis | null }
export const SEGMENTS = ["country", "vertical", "organizationType", "mode", "channel", "workflowVersion", "verificationMode"] as const;
export type Segment = (typeof SEGMENTS)[number];
export interface FunnelReport { window: { from: string; to: string }; minCell: number; abandonDays: number; totals: Kpis; segments: Record<Segment, SegmentRow[]>; dropOff: Array<{ step: string; count: number | null; suppressed: boolean }>; failuresByRequirement: Array<{ requirement: string; count: number }>; notAvailable: { staffActivation: string } }
export interface LiveGauges { openByStatus: Record<string, number>; stalled: number; manualReviewQueue: number; manualReviewOldestAgeSeconds: number; verificationFailures24h: number; provisioningFailures24h: number; activations24h: number; fixtureApplicationsOpen: number }
export interface SuccessOrg { orgRef: string; name: string | null; nameAr: string | null; product: string; healthScore: number; consent: boolean; optedOut: boolean; signals: Array<{ id: string; signal: string; source: string; cohort: string; firstSeenAt: string; nudges: number }> }
export interface SuccessOverview { config: { abandonDays: number; perSignalCooldownDays: number; maxPerOrgPer30Days: number; holdoutPct: number; resolveWithinDays: number }; nudgesEnabled: boolean; bySignal: Array<{ signal: string; open: number }>; nudges30d: Array<{ status: string; count: number }>; organisations: SuccessOrg[] }
export interface Rate { n: number; resolvedPct: number | null; suppressed: boolean }
export interface Effectiveness { resolveWithinDays: number; overall: { nudged: Rate; holdout: Rate; upliftPoints: number | null }; bySignal: Array<{ signal: string; nudged: Rate; holdout: Rate; upliftPoints: number | null }> }

const qs = (o: Record<string, string | undefined>) => { const p = Object.entries(o).filter(([, v]) => v); return p.length ? `?${p.map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&")}` : ""; };
export const useFunnel = (f: Record<string, string | undefined>) => useQuery({ queryKey: ["onboarding-kpis", f], retry: 0, queryFn: () => rawApi<FunnelReport>("GET", `/admin/onboarding-kpis${qs(f)}`) });
export const useLiveGauges = () => useQuery({ queryKey: ["onboarding-kpis", "live"], retry: 0, refetchInterval: 60_000, queryFn: () => rawApi<LiveGauges>("GET", "/admin/onboarding-kpis/live") });
export const useSuccess = () => useQuery({ queryKey: ["provider-success"], retry: 0, queryFn: () => rawApi<SuccessOverview>("GET", "/admin/provider-success") });
export const useEffectiveness = () => useQuery({ queryKey: ["provider-success", "effectiveness"], retry: 0, queryFn: () => rawApi<Effectiveness>("GET", "/admin/provider-success/effectiveness") });
const useInv = () => { const qc = useQueryClient(); return () => void qc.invalidateQueries({ queryKey: ["provider-success"] }); };
export const useEvaluate = () => { const inv = useInv(); return useMutation({ mutationFn: () => rawApi("POST", "/admin/provider-success/evaluate", {}), onSuccess: inv }); };
export const useSetPreference = () => { const inv = useInv(); return useMutation({ mutationFn: (v: { orgRef: string; consent?: boolean; source?: string; optOut?: boolean }) => rawApi("PUT", `/admin/provider-success/preferences/${encodeURIComponent(v.orgRef)}`, { consent: v.consent, source: v.source, optOut: v.optOut }), onSuccess: inv }); };
