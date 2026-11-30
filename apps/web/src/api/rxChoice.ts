// eRx P2-5 patient hooks over /api/v1/me/prescriptions/:id/pharmacy: which connected pharmacies can receive this prescription, who has it, choose or change. Own data only.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toApiError } from "./errors";
import { useAuth } from "@/auth/AuthProvider";

export interface RxPharmacy { id: string; partnerId: string; name: string; pickup: boolean; deliveryEnabled: boolean }
export type RxHandoff = "NOT_SENT_BY_CLINIC" | "WAITING" | "DELIVERED" | "PROBLEM";
export type RxChangeBlocked = null | "RX_ALREADY_DISPENSED" | "PHARMACY_STATE_UNKNOWN" | "RX_HANDOFF_PAYLOAD_GONE" | "RX_NOT_ACTIVE";
export interface RxChoice {
  prescription: { recordId: string; state: "ACTIVE" | "CANCELLED" | "SUPERSEDED" };
  eligible: RxPharmacy[]; eligibleUnavailable: boolean;
  chosen: { partnerId: string; pharmacyId: string | null; name: string | null; chosenAt: string; handoff: RxHandoff } | null;
  canChange: boolean; changeBlocked: RxChangeBlocked; withdrawnPartnerIds: string[];
  dataShared: ("MEDICINES_AND_DOSES" | "PRESCRIBER_AND_CLINIC" | "PATIENT_REFERENCE" | "CONSENT_PROOF")[];
}
export interface RxChosenResult { changed: boolean; unchanged: boolean; previousNotified: boolean; released: number }

async function call<T>(token: string | null, method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${window.location.origin}/api/v1${path}`, { method, headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw toApiError(r.status, json);
  return json as T;
}
const key = (id: string) => ["rxChoice", id] as const;
export const useRxChoice = (recordId: string) => { const t = useAuth().user?.token ?? null; return useQuery({ queryKey: key(recordId), enabled: !!recordId, retry: 0, queryFn: () => call<RxChoice>(t, "GET", `/me/prescriptions/${encodeURIComponent(recordId)}/pharmacy`) }); };
export const useChooseRxPharmacy = (recordId: string) => {
  const t = useAuth().user?.token ?? null; const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { partnerId: string; pharmacyId: string }) => call<RxChosenResult>(t, "PUT", `/me/prescriptions/${encodeURIComponent(recordId)}/pharmacy`, { ...v, acknowledgedShare: true }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key(recordId) }),
  });
};
