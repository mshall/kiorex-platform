import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

/** eRx relay monitor (ops). Ids and closed codes only: the API never returns a payload, a name or a drug. */
export type RelayStatus = "PARKED" | "PENDING" | "SENDING" | "FAILED" | "SENT" | "DEAD" | "SKIPPED";
export interface RelayStats { parked: number; pending: number; failed: number; dead: number; sent: number; lagMs: number; lagAlert: boolean; attention: boolean }
export interface RelayRow {
  id: string; seq: number; eventId: string; type: "PrescriptionIssued" | "PrescriptionCancelled" | "PrescriptionSuperseded"; clinicId: string; encounterId: string; prescriptionId: string; version: number;
  registrationId: string | null; registrationName: string | null; status: RelayStatus; reason: string | null; attempts: number; nextAttemptAt: string | null; lastError: string | null; lastHttpStatus: number | null;
  outcome: string | null; occurredAt: string; receivedAt: string; sentAt: string | null; deadAt: string | null;
}
export interface RelayMetrics {
  windowHours: number;
  window: { received: number; routed: number; parked: number; delivered: number; failedOrDead: number; deliveryRate: number | null };
  deliveryLag: { count: number; p50Ms: number | null; p95Ms: number | null; maxMs: number | null };
  retrying: number; oldestParkedAgeMs: number | null; oldestPendingAgeMs: number | null;
  perPharmacy: { registrationId: string; delivered: number; failed: number; dead: number; p95LagMs: number | null }[];
  alerts: { lag: boolean; dead: boolean; parkedStale: boolean };
}
export interface RelayList { stats: RelayStats; items: RelayRow[] }
export interface RetentionStatus { dryRun: boolean; policy: { choiceKeepDays: number; years: number; hardDelete: boolean; yearsRaisedToFloor: boolean }; payloadsDropped: number; rowsDeleted: number; wouldDropPayloads: number; wouldDeleteRows: number }

const KEY = ["rx-relay"] as const;
export const useRelayList = (status: string) => useQuery({ queryKey: [...KEY, "list", status], refetchInterval: 15_000, queryFn: () => rawApi<RelayList>("GET", `/admin/rx-relay?take=100${status ? `&status=${encodeURIComponent(status)}` : ""}`) });
export const useRelayMetrics = () => useQuery({ queryKey: [...KEY, "metrics"], refetchInterval: 60_000, queryFn: () => rawApi<RelayMetrics>("GET", "/admin/rx-relay/metrics?hours=24") });
export const useRelayPharmacies = (enabled: boolean) => useQuery({ queryKey: [...KEY, "pharmacies"], enabled, queryFn: () => rawApi<{ id: string; name: string }[]>("GET", "/admin/rx-relay/pharmacies") });
export const useRetentionStatus = () => useQuery({ queryKey: [...KEY, "retention"], queryFn: () => rawApi<RetentionStatus>("GET", "/admin/rx-relay/retention") });
const useInv = () => { const qc = useQueryClient(); return () => void qc.invalidateQueries({ queryKey: KEY }); };
export const useReplay = () => { const inv = useInv(); return useMutation({ mutationFn: (v: { id: string; note?: string }) => rawApi<{ ok: boolean; status?: string }>("POST", `/admin/rx-relay/${v.id}/replay`, v.note ? { note: v.note } : {}), onSuccess: inv }); };
export const useDismiss = () => { const inv = useInv(); return useMutation({ mutationFn: (v: { id: string; note: string }) => rawApi<{ ok: boolean }>("POST", `/admin/rx-relay/${v.id}/dismiss`, { note: v.note }), onSuccess: inv }); };
export const useBind = () => { const inv = useInv(); return useMutation({ mutationFn: (v: { clinicId: string; encounterId: string; registrationId: string; note: string }) => rawApi<{ bound: true; released: number }>("POST", "/admin/rx-relay/bind", v), onSuccess: inv }); };
export const useRunRetention = () => { const inv = useInv(); return useMutation({ mutationFn: () => rawApi<RetentionStatus>("POST", "/admin/rx-relay/retention/run", { dryRun: false }), onSuccess: inv }); };
