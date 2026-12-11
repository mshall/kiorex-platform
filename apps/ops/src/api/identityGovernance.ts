import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

/** Identity Governance Center. The API decides who may see and decide what; steward lists carry ids and states only. */
export const ENTITY_TYPES = ["PRACTITIONER", "ORGANIZATION", "FACILITY", "BRANCH", "WORKFORCE"] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export interface Item { id: string; status?: string; type?: string; subjectKind?: string; targetKind?: string; practitionerId?: string }
export interface Queues {
  domains: { entityType: EntityType; duplicates: number; pendingProposals: { id: string; kind: string }[]; unverified: string[]; suspended: string[]; suspendedMappings: { id: string; product: string }[]; disputes?: { id: string; entityId: string }[] }[];
  credentialVerification: Item[]; revokedCredentials: Item[]; accountClaims: Item[]; ownershipDisputes: Item[]; membershipDisputes: Item[]; relationshipDisputes: Item[];
  migrationExceptions: { runId: string; source: string; count: number }[]; patientConflicts: number | null; locks: { merge: boolean; migrationApply: boolean };
}
export interface Candidate { id: string; aId: string; bId: string; strength: "STRONG" | "WEAK"; reasons: string[] }
export interface Proposal { id: string; kind: string; entityType: string; payload: unknown; reason: string; evidenceRefs: string[]; contentHash: string; status: string; proposedBy: string }
export interface Detail {
  entityType: EntityType; record: Record<string, unknown> & { id: string; status: string };
  registrations: { id: string; market: string; authority: string; scheme: string; status: string }[];
  mappings: { id: string; product: string; localId: string; status: string }[];
  merges: { id: string; sourceId: string; targetId: string; undoneAt: string | null }[];
  previousNames: { id: string; legalName: string; legalNameAr: string }[];
  disputes?: { id: string; status: string; reason: string }[];
  units?: { id: string; kind: string; code: string; nameEn: string; nameAr: string; active: boolean }[];
  control?: { id: string; type: string; sourceKind: string; sourceId: string; status: string }[];
}
export interface Run { id: string; source: string; status: string; summary: Record<string, number> }
export interface Report {
  runId: string; status: string; total: number; byEntity: Record<string, Record<string, number>>;
  plan: { mapOnApply: number; alreadyMapped: number; needsReview: number; notInRegistry: number };
  duplicatesInSources: { localId: string; product: string }[][]; ambiguous: { localId: string; product: string; candidateIds: string[] }[];
}
export const SOURCES = ["MARKETPLACE_LISTINGS", "LAB_FACILITIES", "IMAGING_FACILITIES", "MEDICAL_TRAVEL_AGENCIES"] as const;

const KEY = "identity-governance";
const get = <T,>(path: string) => rawApi<T>("GET", `/identity/${path}`);
export const useQueues = () => useQuery({ queryKey: [KEY, "queues"], retry: 0, queryFn: () => get<Queues>("governance/queues") });
export const useCandidates = (type: EntityType) => useQuery({ queryKey: [KEY, "duplicates", type], retry: 0, queryFn: () => get<Candidate[]>(`governance/duplicates?entityType=${type}`) });
export const useProposal = (id: string | null) => useQuery({ queryKey: [KEY, "proposal", id], enabled: !!id, retry: 0, queryFn: () => get<Proposal>(`governance/proposals/${encodeURIComponent(id!)}`) });
export const useDetail = (ref: { type: EntityType; id: string } | null) => useQuery({ queryKey: [KEY, "record", ref?.type, ref?.id], enabled: !!ref, retry: 0, queryFn: () => get<Detail>(`records/${ref!.type}/${encodeURIComponent(ref!.id)}`) });
export const useRuns = () => useQuery({ queryKey: [KEY, "runs"], retry: 0, queryFn: () => get<Run[]>("migration/runs") });
export const useReport = (id: string | null) => useQuery({ queryKey: [KEY, "report", id], enabled: !!id, retry: 0, queryFn: () => get<Report>(`migration/runs/${encodeURIComponent(id!)}/summary`) });
export const usePost = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: { path: string; body?: unknown }) => rawApi<unknown>("POST", `/identity/${v.path}`, v.body ?? {}), onSettled: () => void qc.invalidateQueries({ queryKey: [KEY] }) });
};
