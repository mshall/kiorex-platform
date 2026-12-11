// Dental invoices and Kiorly Pay payments for the patient, through Kiorly's dental-care proxy (close-platform, own link only; Passport token):
//   GET  /api/v1/me/dental/links/:linkId/invoices
//   POST /api/v1/me/dental/links/:linkId/invoices/:invoiceId/payments   (Idempotency-Key required; same key = same answer)
//   GET  /api/v1/me/dental/links/:linkId/payments[/:intentId]
//   GET  /api/v1/me/dental/links/:linkId/refunds
// Gated by the practice's `dental.kiorly_pay` (403 FEATURE_DISABLED) under `dental.patient_app`. Paid only from the status read, never from a return URL.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";
import { nextPollDelayMs, type CheckoutAction } from "@/modules/pay/contract";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o?: { body?: unknown; headers?: Record<string, string> }): R<D> };
const base = (linkId: string) => `/api/v1/me/dental/links/${encodeURIComponent(linkId)}`;

export const DENTAL_PAY_METHODS = ["card", "wallet", "cash_reference", "bank_transfer", "qr", "bnpl"] as const;
export type DentalPayMethod = (typeof DENTAL_PAY_METHODS)[number];
export interface DentalPayment { intentId: string; invoiceId: string; purpose: string; model?: string; amountMinor: number; currency: string; status: string; capturedMinor?: number; refundedMinor?: number; payUrl: string | null; createdAt: string; refunds: { refundId: string; amountMinor: number; status: string; createdAt: string }[] }
export interface DentalInvoice { invoiceId: string; number: string; planId: string | null; currency: string; issuedAt: string; totalMinor: number; paidMinor: number; balanceMinor: number; startedMinor: number; payableMinor: number; instalments: DentalPayment[] }
export interface DentalPayStart { intentId: string; invoiceId: string; purpose: string; amountMinor: number; currency: string; status: string; nextAction: CheckoutAction | null }

/** Paid only for SUCCEEDED or PARTIALLY_REFUNDED (the gateway's signed callback); FAILED, CANCELED and REFUNDED are final too. */
export const dentalPayFinal = (s: string) => ["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED", "FAILED", "CANCELED", "CANCELLED", "EXPIRED"].includes(s);
export const dentalPaid = (s: string) => s === "SUCCEEDED" || s === "PARTIALLY_REFUNDED";
/** The amount to send: omit for everything payable; otherwise an integer between 1 and payableMinor. */
export function amountToSend(text: string, payableMinor: number): { ok: boolean; amountMinor?: number } {
  const t = text.trim().replace(/,/g, "."); if (!t) return { ok: payableMinor > 0 };
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return { ok: false };
  const [a, b = ""] = t.split("."); const v = Number(a) * 100 + Number((b + "00").slice(0, 2));
  return v > 0 && v <= payableMinor ? { ok: true, amountMinor: v === payableMinor ? undefined : v } : { ok: false };
}
/** What to render after starting: the server's action, or a redirect to payUrl when the action failed validation (null), or pending. */
export function actionFor(start: Pick<DentalPayStart, "nextAction"> | null, payment: Pick<DentalPayment, "payUrl" | "status"> | null): CheckoutAction {
  if (start?.nextAction) return start.nextAction;
  if (payment?.payUrl && /^https:\/\//.test(payment.payUrl) && (payment.status === "REQUIRES_ACTION" || payment.status === "REQUIRES_METHOD")) return { type: "redirect", url: payment.payUrl };
  return { type: "pending", pollAfterMs: 3000 };
}
export const dentalPayKey = (invoiceId: string, now = Date.now()) => `app.dental.${invoiceId.replace(/[^A-Za-z0-9_.:-]/g, "").slice(0, 60)}.${now.toString(36)}`;

export const useDentalInvoices = (linkId: string, enabled = true) => useQuery({ queryKey: ["dental", "invoices", linkId], enabled: enabled && !!linkId, retry: 0, queryFn: () => send(raw.GET<{ invoices: DentalInvoice[] }>(`${base(linkId)}/invoices`)) });
export function useStartDentalPayment(linkId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { invoiceId: string; method: DentalPayMethod; amountMinor?: number; key: string; channel: "web" | "ios" | "android" }) =>
      send(raw.POST<DentalPayStart>(`${base(linkId)}/invoices/${encodeURIComponent(b.invoiceId)}/payments`, { body: { method: b.method, channel: b.channel, ...(b.amountMinor ? { amountMinor: b.amountMinor } : {}) }, headers: { "Idempotency-Key": b.key } })),
    onSuccess: (r) => { qc.setQueryData(["dental", "start", linkId, r.intentId], r); void qc.invalidateQueries({ queryKey: ["dental", "invoices", linkId] }); },
  });
}
export const useDentalPayment = (linkId: string, intentId: string) => useQuery({
  queryKey: ["dental", "payment", linkId, intentId], enabled: !!linkId && !!intentId, retry: 0,
  queryFn: () => send(raw.GET<DentalPayment>(`${base(linkId)}/payments/${encodeURIComponent(intentId)}`)),
  refetchInterval: (q) => { const d = q.state.data as DentalPayment | undefined; return d && dentalPayFinal(d.status) ? false : nextPollDelayMs(Math.min(q.state.dataUpdateCount, 4), 2000, 15000); },
});
export const useDentalRefunds = (linkId: string, enabled = true) => useQuery({ queryKey: ["dental", "refunds", linkId], enabled: enabled && !!linkId, retry: 0, queryFn: () => send(raw.GET<{ refunds: { refundId: string; amountMinor: number; status: string; createdAt: string; intentId: string; invoiceId: string; currency: string }[] }>(`${base(linkId)}/refunds`)) });
