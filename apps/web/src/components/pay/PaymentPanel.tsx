import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BadgeCheck, Banknote, Check, CircleX, CreditCard, Landmark, QrCode, RefreshCw, Smartphone, Store, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/api/errors";
import { CardSkeleton, ErrorState } from "@/components/states";
import { StatusBanner, StatusChip, type Tone } from "@/components/kit";
import { CheckoutActionView } from "./CheckoutActionView";
import { useConfirmPayment, useMyPayment, usePaymentMethods, type PatientRefund } from "@/api/patientPay";
import { isPaidState, type MethodFamily } from "@/lib/checkoutAction";
import { formatDateTime, formatMinor } from "@/lib/format";
import { cn } from "@/lib/utils";

const METHOD_ICON: Record<MethodFamily, typeof CreditCard> = { card: CreditCard, wallet: Wallet, cash_reference: Banknote, bank_transfer: Landmark, qr: QrCode, bnpl: Smartphone, pos: Store };
export const stateTone = (s: string): Tone => (isPaidState(s) ? "success" : s === "FAILED" || s === "CANCELED" ? "danger" : s === "REQUIRES_METHOD" || s === "REQUIRES_ACTION" ? "warning" : "info");
export const refundTone = (s: string): Tone => (s === "SETTLED" ? "success" : s === "FAILED" ? "danger" : "info");

/** Method families for this payment, from the capability API. Only what is available now; a scheme mark only where the scheme requires it. */
export function MethodPicker({ paymentId, onPay, busy }: { paymentId: string; onPay: (m: MethodFamily) => void; busy: boolean }) {
  const { t } = useTranslation();
  const q = usePaymentMethods(paymentId, true);
  const [picked, setPicked] = useState<MethodFamily | null>(null);
  if (q.isLoading) return <CardSkeleton rows={2} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const methods = q.data?.methods ?? [];
  if (!methods.length) return <StatusBanner tone="warning" icon={<CircleX />} title={t("pay.noMethodsTitle")} data-testid="pay-no-methods"><p>{t("pay.noMethodsBody")}</p></StatusBanner>;
  const choice = picked && methods.some((m) => m.method === picked) ? picked : null;
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (choice && !busy) onPay(choice); }} data-testid="pay-method-picker">
      <fieldset className="space-y-3">
        <legend className="mb-2 text-lg font-semibold">{t("pay.chooseMethod")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {methods.map((m) => {
            const Icon = METHOD_ICON[m.method] ?? CreditCard; const on = choice === m.method;
            return (
              <label key={m.method} className={cn("kx-card flex min-h-14 cursor-pointer items-center gap-3 p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", on ? "border-primary bg-accent" : "hover:border-primary/40")} data-testid={`pay-method-${m.method}`}>
                <input type="radio" name="pay-method" value={m.method} checked={on} onChange={() => setPicked(m.method)} className="sr-only" />
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl [&_svg]:h-5 [&_svg]:w-5", on ? "bg-primary text-primary-foreground" : "bg-muted text-ocean")} aria-hidden="true">{on ? <Check /> : <Icon />}</span>
                <span className="min-w-0 flex-1"><span className="block font-semibold">{t(`pay.method.${m.method}`)}</span><span className="block text-sm text-muted-foreground">{t(`pay.methodHint.${m.method}`)}</span>
                  {m.brandingRequired.length > 0 && <span className="mt-1 block text-xs text-muted-foreground">{m.brandingRequired.join(" · ")}</span>}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={!choice || busy} data-testid="pay-confirm">{t("pay.payNow")}</Button>
    </form>
  );
}

function RefundList({ refunds, currency }: { refunds: PatientRefund[]; currency: string }) {
  const { t, i18n } = useTranslation();
  if (!refunds.length) return null;
  return (
    <section className="space-y-2" aria-labelledby="pay-refunds-h" data-testid="pay-refunds">
      <h3 id="pay-refunds-h" className="text-base font-semibold">{t("pay.refundsTitle")}</h3>
      <ul className="divide-y rounded-xl border">
        {refunds.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm" data-testid="pay-refund">
            <span><span className="kx-label-num font-semibold">{formatMinor(r.amountMinor, i18n.language, r.currency || currency)}</span> · <span className="text-muted-foreground">{formatDateTime(r.settledAt ?? r.requestedAt, i18n.language)}</span></span>
            <StatusChip tone={refundTone(r.status)}>{t(`pay.refundStatus.${r.status}`, { defaultValue: r.status })}</StatusChip>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * One payment, as the server sees it: choose a method (capability API), then the checkout action, then the outcome. The page never concludes "paid" from the
 * browser coming back from a provider: `returned` only changes the wording while the state is still open, and the state comes from GET me/payments/:id.
 */
export function PaymentPanel({ paymentId, returned = false }: { paymentId: string; returned?: boolean }) {
  const { t, i18n } = useTranslation();
  const q = useMyPayment(paymentId);
  const confirm = useConfirmPayment(paymentId);
  if (q.isLoading) return <CardSkeleton rows={3} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const p = q.data!;
  const lang = i18n.language;
  const err = confirm.error instanceof ApiError ? confirm.error : confirm.error ? new ApiError(0, "GENERIC", "") : null;
  return (
    <section className="kx-card space-y-5 p-5 sm:p-6" aria-labelledby="pay-panel-h" data-testid="payment-panel" data-state={p.state}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="pay-panel-h" className="text-xl">{t("pay.title")}</h2><p className="kx-label-num text-2xl font-semibold" data-testid="pay-amount">{formatMinor(p.amount.amountMinor, lang, p.amount.currency)}</p></div>
        <StatusChip tone={stateTone(p.state)} data-testid="pay-state">{t(`pay.state.${p.state}`, { defaultValue: p.state })}</StatusChip>
      </header>
      <div aria-live="polite" className="space-y-4">
        {isPaidState(p.state) && <StatusBanner tone="success" icon={<BadgeCheck />} title={t(p.state === "AUTHORIZED" ? "pay.authorizedTitle" : "pay.paidTitle")} data-testid="pay-done"><p>{t(p.state === "AUTHORIZED" ? "pay.authorizedBody" : "pay.paidBody")}</p></StatusBanner>}
        {(p.state === "FAILED" || p.state === "CANCELED") && <StatusBanner tone="danger" icon={<CircleX />} title={t(p.state === "FAILED" ? "pay.failedTitle" : "pay.canceledTitle")} data-testid="pay-failed"><p>{t("pay.failedBody")}</p></StatusBanner>}
        {p.state === "UNKNOWN" && <StatusBanner tone="info" icon={<RefreshCw />} title={t("pay.unknownTitle")} data-testid="pay-unknown"><p>{t("pay.unknownBody")}</p></StatusBanner>}
        {returned && (p.state === "REQUIRES_ACTION" || p.state === "PROCESSING") && <StatusBanner tone="info" icon={<RefreshCw />} title={t("pay.returnedTitle")} data-testid="pay-returned"><p>{t("pay.returnedBody")}</p></StatusBanner>}
        {p.state === "REQUIRES_METHOD" && p.orchestrated && <MethodPicker paymentId={p.id} busy={confirm.isPending} onPay={(m) => confirm.mutate(m)} />}
        {err && <StatusBanner tone="danger" icon={<CircleX />} data-testid="pay-confirm-error"><p>{t(`pay.err.${err.code}`, { defaultValue: t("pay.err.GENERIC") })}</p></StatusBanner>}
        {(p.state === "REQUIRES_ACTION" || p.state === "PROCESSING") && <CheckoutActionView action={p.nextAction} />}
      </div>
      <RefundList refunds={p.refunds} currency={p.amount.currency} />
    </section>
  );
}
