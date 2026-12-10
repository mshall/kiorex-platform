import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

/** Identity Resolution Center. References only: no names, phones or documents come back from these routes. */
export interface IdentityQueue {
  proposals: { proposalId: string; kind: "MERGE" | "UNMERGE"; ageHours: number }[];
  pendingSources: { sourceRef: string; ageHours: number }[];
  suspendedMappings: { mappingId: string; orgRef: string }[];
  suspendedIdentities: { kupid: string }[];
}
export interface DryRun { counts: { ELIGIBLE: number; ALREADY_MAPPED: number; NEEDS_VERIFICATION: number; CONFLICT: number } }

export const useIdentityQueue = () => useQuery({ queryKey: ["identity-queue"], retry: 0, queryFn: () => rawApi<IdentityQueue>("GET", "/admin/empi/queue") });
export const useIdentityAction = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: { path: string; reason?: string }) => rawApi("POST", `/admin/empi/${v.path}`, v.reason ? { reason: v.reason } : {}), onSuccess: () => void qc.invalidateQueries({ queryKey: ["identity-queue"] }) });
};
export const useMigrationDryRun = () => useMutation({ mutationFn: () => rawApi<DryRun>("POST", "/admin/empi/migration/dry-run", {}) });
