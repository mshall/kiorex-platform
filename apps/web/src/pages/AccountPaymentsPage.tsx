import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { CreditCard, ReceiptText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardSkeleton, ErrorState } from "@/components/states";
import { IconTile, PageHeader, StatusChip } from "@/components/kit";
import { refundTone } from "@/components/pay/PaymentPanel";
import { useMyRefunds, useRevokeSavedMethod, useSavedMethods, type SavedMethod } from "@/api/patientPay";
import { formatDateTime, formatMinor } from "@/lib/format";

const methodLabel = (m: SavedMethod, t: TFunction) =>
  [m.brand ?? t(`pay.method.${m.methodFamily}`, { defaultValue: m.methodFamily }), m.last4 ? `•••• ${m.last4}` : null].filter(Boolean).join(" ");

/** `/account/payments`: own saved methods (list, remove) and own refunds with their status (Kiorly Pay, WS5; behind KX_PAY_ORCHESTRATION). */
export default function AccountPaymentsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const saved = useSavedMethods();
  const refunds = useMyRefunds();
  const revoke = useRevokeSavedMethod();
  const [target, setTarget] = useState<SavedMethod | null>(null);
  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="account-payments">
      <PageHeader title={t("pay.accountTitle")} hint={t("pay.accountHint")} icon={<CreditCard />} />

      <section aria-labelledby="saved-h" className="space-y-3">
        <h2 id="saved-h" className="text-xl">{t("pay.savedTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("pay.savedHint")}</p>
        {saved.isLoading ? <CardSkeleton rows={1} /> : saved.error ? <ErrorState error={saved.error} onRetry={() => void saved.refetch()} />
          : !saved.data?.savedMethods.length ? <p className="kx-card p-4 text-sm text-muted-foreground" data-testid="saved-none">{t("pay.savedNone")}</p>
          : (
            <ul className="space-y-3" data-testid="saved-list">
              {saved.data.savedMethods.map((m) => (
                <li key={m.id} className="kx-card flex flex-wrap items-center gap-3 p-4" data-testid="saved-method">
                  <IconTile><CreditCard /></IconTile>
                  <div className="min-w-0 flex-1"><p className="font-semibold" dir="auto">{methodLabel(m, t)}</p>
                    <p className="text-sm text-muted-foreground">{m.expMonth && m.expYear ? t("pay.expires", { date: `${String(m.expMonth).padStart(2, "0")}/${String(m.expYear).slice(-2)}` }) : null}{m.status !== "ACTIVE" ? ` · ${t(`pay.savedStatus.${m.status}`, { defaultValue: m.status })}` : ""}</p></div>
                  <Button variant="outline" onClick={() => setTarget(m)} data-testid="saved-revoke"><Trash2 aria-hidden="true" />{t("pay.remove")}<span className="sr-only">: {methodLabel(m, t)}</span></Button>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section aria-labelledby="refunds-h" className="space-y-3">
        <h2 id="refunds-h" className="text-xl">{t("pay.refundsTitle")}</h2>
        {refunds.isLoading ? <CardSkeleton rows={1} /> : refunds.error ? <ErrorState error={refunds.error} onRetry={() => void refunds.refetch()} />
          : !refunds.data?.refunds.length ? <p className="kx-card p-4 text-sm text-muted-foreground" data-testid="refunds-none">{t("pay.refundsNone")}</p>
          : (
            <ul className="space-y-3" data-testid="refund-list">
              {refunds.data.refunds.map((r) => (
                <li key={r.id} className="kx-card flex flex-wrap items-center gap-3 p-4" data-testid="refund-row" data-status={r.status}>
                  <IconTile tone={refundTone(r.status)}><ReceiptText /></IconTile>
                  <div className="min-w-0 flex-1"><p className="kx-label-num font-semibold">{formatMinor(r.amountMinor, lang, r.currency)}</p>
                    <p className="text-sm text-muted-foreground">{t(`pay.subject.${r.subject.kind}`, { defaultValue: t("pay.subject.OTHER") })} · {formatDateTime(r.requestedAt, lang)}</p>
                    {r.status === "SETTLED" && r.settledAt && <p className="text-sm text-muted-foreground">{t("pay.refundSettledOn", { when: formatDateTime(r.settledAt, lang) })}</p>}
                    {r.status === "REQUESTED" && <p className="text-sm text-muted-foreground">{t("pay.refundRequestedHint")}</p>}
                    {r.status === "FAILED" && <p className="text-sm text-muted-foreground">{t("pay.refundFailedHint")}</p>}</div>
                  <StatusChip tone={refundTone(r.status)} data-testid="refund-status">{t(`pay.refundStatus.${r.status}`, { defaultValue: r.status })}</StatusChip>
                </li>
              ))}
            </ul>
          )}
      </section>

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent data-testid="saved-revoke-dialog">
          <DialogHeader><DialogTitle>{t("pay.removeTitle")}</DialogTitle><DialogDescription>{t("pay.removeBody", { method: target ? methodLabel(target, t) : "" })}</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setTarget(null)}>{t("appointment.keep")}</Button>
            <Button variant="destructive" disabled={revoke.isPending} onClick={() => target && revoke.mutate(target.id, { onSuccess: () => setTarget(null) })} data-testid="saved-revoke-confirm">{t("pay.remove")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
