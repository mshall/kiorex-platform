// WP6 UX-02 patient wallet hooks. NEEDS_API: GET/POST under /me/prescriptions/:id/wallet do not exist yet (the verification model of WP4 is not bound to patient records).
// Until they do, a 404 means "no extra information": the wallet shows only what the vault already knows and never invents a status.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toApiError } from "./errors";
import { useAuth } from "@/auth/AuthProvider";
import type { MedicationHistoryEntry, ScheduleEntry, Verdicts } from "@/lib/rxWallet";

export interface RxWalletExtras {
  rxState?: string | null;
  verdicts?: Verdicts | null;
  requiresAuthorisation?: boolean | null;
  expiresAt?: string | null;
  refill?: { allowed: boolean; remaining: number } | null;
  pharmacies?: { id: string; name: string; availability?: string | null; pickup?: boolean; deliveryEnabled?: boolean }[] | null;
  schedule?: ScheduleEntry[] | null;
  history?: MedicationHistoryEntry[] | null;
}

async function call<T>(token: string | null, method: string, path: string, body?: unknown): Promise<T | null> {
  const r = await fetch(`${window.location.origin}/api/v1${path}`, { method, headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (r.status === 404) return null;
  const json = await r.json().catch(() => null);
  if (!r.ok) throw toApiError(r.status, json);
  return json as T;
}
const key = (id: string) => ["rxWallet", id] as const;
export const useRxWalletExtras = (recordId: string) => {
  const t = useAuth().user?.token ?? null;
  return useQuery({ queryKey: key(recordId), enabled: !!recordId, retry: 0, queryFn: () => call<RxWalletExtras>(t, "GET", `/me/prescriptions/${encodeURIComponent(recordId)}/wallet`) });
};
export const useRequestRefill = (recordId: string) => {
  const t = useAuth().user?.token ?? null; const qc = useQueryClient();
  return useMutation({ mutationFn: () => call<{ requested: boolean }>(t, "POST", `/me/prescriptions/${encodeURIComponent(recordId)}/wallet/refill-requests`, {}), onSuccess: () => void qc.invalidateQueries({ queryKey: key(recordId) }) });
};
