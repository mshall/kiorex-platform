// Patient side of Kiorly Pay (WS5): kiorex-platform apps/api/src/patient-pay. Behind KX_PAY_ORCHESTRATION (403 FEATURE_DISABLED renders "unavailable").
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./client";
import { normaliseAction, pollDelayMs, type CheckoutAction, type IntentState, type MethodFamily } from "@/lib/checkoutAction";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o?: { body?: unknown }): R<D> };
const BASE = "/api/v1/me";
const enc = encodeURIComponent;

export interface PatientRefund { id: string; paymentId: string; amountMinor: number; currency: string; status: string; requestedAt: string; settledAt: string | null; failedAt: string | null; subject: { kind: string; id: string | null } }
export interface PatientPayment { id: string; orchestrated: boolean; state: IntentState | string; amount: { amountMinor: number; currency: string }; refundedMinor: number; method: string | null; nextAction: CheckoutAction; subject: { kind: string; id: string | null }; refunds: PatientRefund[]; createdAt: string }
export interface AvailableMethod { method: MethodFamily; brandingRequired: string[] }
export interface SavedMethod { id: string; methodFamily: string; brand: string | null; last4: string | null; expMonth: number | null; expYear: number | null; mitAllowed: boolean; status: string; createdAt: string }

const normalise = (p: PatientPayment): PatientPayment => ({ ...p, nextAction: normaliseAction(p.nextAction) });
export const payKeys = { payment: (id: string) => ["pay", "payment", id] as const, methods: (id: string) => ["pay", "methods", id] as const, saved: ["pay", "saved"] as const, refunds: ["pay", "refunds"] as const };

/** The payment as the SERVER sees it, re-read while it is not final: a provider's return to this site changes nothing until a verified event does. */
export const useMyPayment = (id: string) => useQuery({
  queryKey: payKeys.payment(id), enabled: !!id, retry: 0,
  queryFn: async () => normalise(await unwrap(raw.GET<PatientPayment>(`${BASE}/payments/${enc(id)}`))),
  refetchInterval: (q) => (q.state.data ? pollDelayMs(q.state.data.state, q.state.data.nextAction) : false),
});
export const usePaymentMethods = (id: string, enabled: boolean) => useQuery({ queryKey: payKeys.methods(id), enabled: !!id && enabled, retry: 0, queryFn: () => unwrap(raw.GET<{ methods: AvailableMethod[] }>(`${BASE}/payments/${enc(id)}/methods`)) });
export function useConfirmPayment(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (method: MethodFamily) => normalise(await unwrap(raw.POST<PatientPayment>(`${BASE}/payments/${enc(id)}/confirm`, { body: { method, channel: "web" } }))),
    onSuccess: (p) => { qc.setQueryData(payKeys.payment(id), p); void qc.invalidateQueries({ queryKey: payKeys.methods(id) }); },
  });
}
export const useSavedMethods = () => useQuery({ queryKey: payKeys.saved, retry: 0, queryFn: () => unwrap(raw.GET<{ savedMethods: SavedMethod[] }>(`${BASE}/saved-methods`)) });
export function useRevokeSavedMethod() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => unwrap(raw.POST<{ id: string; status: string }>(`${BASE}/saved-methods/${enc(id)}/revoke`)), onSuccess: () => { void qc.invalidateQueries({ queryKey: payKeys.saved }); } });
}
export const useMyRefunds = () => useQuery({ queryKey: payKeys.refunds, retry: 0, queryFn: () => unwrap(raw.GET<{ refunds: PatientRefund[] }>(`${BASE}/refunds`)) });
