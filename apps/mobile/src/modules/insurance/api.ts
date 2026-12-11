// Patient-declared insurance memberships: /api/v1/me/insurance. The server keeps only the last four digits and never reports coverage from a declaration.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o: { body: unknown }): R<D>; DELETE<D>(p: string): R<D> };
const BASE = "/api/v1/me/insurance/memberships";

export interface Membership {
  id: string; insurerName: string; planName: string | null; memberNumberLast4: string | null; relationship: string; isPrimary: boolean;
  validUntil: string | null; verificationStatus: string; coverage: { displayAsApproved: boolean; label: string };
}
export interface NewMembership { insurerName: string; planName?: string; memberNumber?: string; relationship: "SELF" | "SPOUSE" | "CHILD" | "OTHER"; isPrimary: boolean }

const KEY = ["insurance"] as const;
export const useMemberships = (enabled = true) => useQuery({ queryKey: KEY, enabled, retry: 0, queryFn: () => send(raw.GET<{ memberships: Membership[] }>(BASE)) });
export const useAddMembership = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: NewMembership) => send(raw.POST<Membership>(BASE, { body })), onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }) });
};
export const useEndMembership = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => send(raw.DELETE<unknown>(`${BASE}/${encodeURIComponent(id)}`)), onSettled: () => void qc.invalidateQueries({ queryKey: KEY }) });
};
