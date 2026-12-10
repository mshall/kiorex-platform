import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

export interface Proof { id: string; level: string; environment: string; evidenceRef: string; approvedAt: string | null; revokedAt: string | null }
export interface QualificationOverview {
  devices: { id: string; manufacturer: string; model: string; firmware: string; category: string; level: string; knownLimitations: string | null; evidence: Proof[] }[];
  integrations: { key: string; label: { en: string; ar: string }; status: string; owner: string | null; knownLimitations: string | null; evidence: Proof[] }[];
}

export const useQualification = () => useQuery({ queryKey: ["qualification"], retry: 0, queryFn: () => rawApi<QualificationOverview>("GET", "/admin/qualification") });
export const useProofAction = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: { id: string; action: "approve" | "revoke" }) => rawApi("POST", `/admin/qualification/evidence/${v.id}/${v.action}`, {}), onSuccess: () => void qc.invalidateQueries({ queryKey: ["qualification"] }) });
};
