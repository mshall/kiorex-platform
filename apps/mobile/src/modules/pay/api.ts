// Kiorly Pay for the patient: payment methods from the capability registry, intents with the standard checkout action, saved methods, refunds.
// Routes (patient-facing, proposed to WS2 pay-core on 3 Dec 2026; see _docs/payments/PAY_PROGRAMME_TRACKER.md, WS5): /api/v1/me/pay/*.
// Behind the flag `kiorex.pay_orchestration` (default OFF; the server also gates on KX_PAY_ORCHESTRATION). No provider name is ever rendered from
// this module: methods carry a family and a bilingual label, brand marks only when `brandingRequired` (Apple Pay, Google Pay, Meeza, mada).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";
import { useFlags } from "@/api/hooks";
import { fulfilmentDecision, nextPollDelayMs, type CheckoutAction, type PaymentIntentStatus } from "./contract";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o?: { body?: unknown; headers?: Record<string, string> }): R<D> };
const BASE = "/api/v1/me/pay";
export const PAY_FLAG = "kiorex.pay_orchestration";

export type PaySubjectType = "BOOKING" | "IMAGING_BOOKING" | "DENTAL_INVOICE" | "LAB_BOOKING" | "PHARMACY_ORDER" | "HOME_VISIT";
export interface PayMethod { family: string; id?: string; label: { en: string; ar: string }; brandingRequired?: boolean }
export interface PayIntent { id: string; status: PaymentIntentStatus | string; amount: { amountMinor: number; currency: string }; refundedMinor?: number; captureMode?: string; method?: string | null; nextAction: CheckoutAction; subject?: { type: string; id: string }; createdAt?: string }
export interface SavedMethod { id: string; brand: string; last4: string; expMonth?: number; expYear?: number; createdAt?: string }
export interface PayRefund { id: string; amountMinor: number; currency: string; status: "PENDING" | "SUCCEEDED" | "FAILED" | string; createdAt?: string }

export const payKeys = { methods: (t: string, id: string) => ["pay", "methods", t, id] as const, intent: (id: string) => ["pay", "intent", id] as const, saved: ["pay", "saved"] as const, refunds: (id: string) => ["pay", "refunds", id] as const };
/** A client-generated key per checkout attempt, so a retried tap never creates a second intent. */
export const idempotencyKey = (subjectId: string, now = Date.now(), rand = Math.random()) => `app.${subjectId.replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 60)}.${now.toString(36)}.${Math.floor(rand * 1e9).toString(36)}`;
/** Final for the screen: stop polling. AUTHORIZED with automatic capture still waits for the signed capture. */
export const isFinal = (i: Pick<PayIntent, "status" | "captureMode">) => fulfilmentDecision(i) !== "WAIT";

export const usePayMethods = (subjectType: PaySubjectType, subjectId: string, enabled = true) => useQuery({ queryKey: payKeys.methods(subjectType, subjectId), enabled: enabled && !!subjectId, retry: 0, queryFn: () => send(raw.GET<{ methods: PayMethod[] }>(`${BASE}/methods?subjectType=${subjectType}&subjectId=${encodeURIComponent(subjectId)}`)) });
export function useCreateIntent() {
  return useMutation({ mutationFn: (b: { subject: { type: PaySubjectType; id: string }; method?: string; savedMethodId?: string; returnUrl?: string; key: string }) => { const { key, ...body } = b; return send(raw.POST<PayIntent>(`${BASE}/intents`, { body, headers: { "Idempotency-Key": key } })); } });
}
/** Re-reads the intent from the server with a bounded backoff until the signed result decides it. */
export const usePayIntent = (id: string | null) => useQuery({
  queryKey: payKeys.intent(id ?? ""), enabled: !!id, retry: 0,
  queryFn: () => send(raw.GET<PayIntent>(`${BASE}/intents/${encodeURIComponent(id!)}`)),
  refetchInterval: (q) => { const d = q.state.data as PayIntent | undefined; return d && isFinal(d) ? false : nextPollDelayMs(Math.min(q.state.dataUpdateCount, 4), 2000, 15000); },
});
export const useSavedMethods = (enabled = true) => useQuery({ queryKey: payKeys.saved, enabled, retry: 0, queryFn: () => send(raw.GET<{ items: SavedMethod[] }>(`${BASE}/saved-methods`)) });
export function useRevokeSaved() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => send(raw.POST<{ revoked: boolean }>(`${BASE}/saved-methods/${encodeURIComponent(id)}/revoke`, { body: {} })), onSuccess: () => void qc.invalidateQueries({ queryKey: payKeys.saved }) }); }
export const useRefunds = (intentId: string | null) => useQuery({ queryKey: payKeys.refunds(intentId ?? ""), enabled: !!intentId, retry: 0, queryFn: () => send(raw.GET<{ items: PayRefund[] }>(`${BASE}/intents/${encodeURIComponent(intentId!)}/refunds`)) });
/** Copy key for a server refusal (closed set; anything else is generic). */
export const PAY_ERRORS = ["FEATURE_DISABLED", "NO_METHOD_AVAILABLE", "SUBJECT_NOT_PAYABLE", "ALREADY_PAID", "AMOUNT_CHANGED", "METHOD_NOT_AVAILABLE", "SAVED_METHOD_REVOKED", "PROVIDER_UNAVAILABLE", "IDEMPOTENCY_CONFLICT"] as const;
export const payErrorKey = (code?: string | null) => ((PAY_ERRORS as readonly string[]).includes(code ?? "") ? code! : "GENERIC");

/** Strict: Kiorly Pay shows only when the server says the flag is ON (unlike `useFeature`, a missing key means OFF). */
export function usePayEnabled() { const { data, isLoading } = useFlags(); const e = (data?.flags as Record<string, { enabled?: boolean }> | undefined)?.[PAY_FLAG]; return { enabled: e?.enabled === true, isLoading }; }
