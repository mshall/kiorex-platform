import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { Badge, Banner, Button, Card, Chip, Field, Row, Sheet, T } from "@/components/ui";
import { formatDay } from "@/lib/format";
import { channel } from "@/modules/pay/api";
import { formatMinor } from "@/modules/pay/money";
import { DENTAL_PAY_METHODS, amountToSend, dentalPaid, dentalPayKey, useDentalInvoices, useStartDentalPayment, type DentalInvoice, type DentalPayMethod } from "./pay";

/** Open invoices of one linked clinic with what can still be paid, and paying all or part of it with Kiorly Pay. Hidden when the practice has online payment off. */
export default function InvoicesSection({ linkId }: { linkId: string }) {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const router = useRouter();
  const q = useDentalInvoices(linkId); const start = useStartDentalPayment(linkId);
  const [inv, setInv] = useState<DentalInvoice | null>(null); const [method, setMethod] = useState<DentalPayMethod | null>(null); const [amount, setAmount] = useState(""); const [key, setKey] = useState(""); const [err, setErr] = useState<string | null>(null);
  if (q.error instanceof ApiError && (q.error.isFeatureDisabled || q.error.code === "FEATURE_DISABLED")) return null; // the practice has online payment off
  if (!q.data?.invoices.length) return null;
  const amt = inv ? amountToSend(amount, inv.payableMinor) : { ok: false };
  const open = (i: DentalInvoice) => { setErr(null); setMethod(null); setAmount(""); setKey(dentalPayKey(i.invoiceId)); setInv(i); };
  const pay = () => { if (!inv || !method || !amt.ok) return; setErr(null);
    start.mutate({ invoiceId: inv.invoiceId, method, amountMinor: amt.amountMinor, key, channel: channel() }, {
      onSuccess: (r) => { setInv(null); router.push({ pathname: "/dental/payment/[linkId]/[intentId]", params: { linkId, intentId: r.intentId } } as never); },
      onError: (e) => { const c = e instanceof ApiError ? e.code : ""; setErr(t(`dentalPay.err.${["METHOD_NOT_ALLOWED", "NOTHING_DUE", "OVERPAYMENT", "ONLINE_PAY_NOT_CONFIGURED", "PAY_UNAVAILABLE", "PAY_NOT_CONFIGURED", "DENTAL_UNAVAILABLE"].includes(c ?? "") ? c : "GENERIC"}`)); },
    }); };
  return (
    <View style={{ gap: 8 }} testID="dental-invoices">
      <T variant="h2" accessibilityRole="header">{t("dentalPay.title")}</T>
      {q.data.invoices.map((i) => (
        <Card key={i.invoiceId} style={{ gap: 6 }} testID={`dental-invoice-${i.invoiceId}`}>
          <Row style={{ justifyContent: "space-between" }}><T weight="semibold" forceLatin>{i.number}</T><T variant="small" muted>{formatDay(i.issuedAt, lang)}</T></Row>
          <Row style={{ justifyContent: "space-between" }}><T muted>{t("dentalPay.balance")}</T><T weight="semibold" testID={`dental-invoice-balance-${i.invoiceId}`}>{formatMinor(i.balanceMinor, i.currency, lang)}</T></Row>
          {i.startedMinor > 0 ? <T variant="small" muted>{t("dentalPay.started", { amount: formatMinor(i.startedMinor, i.currency, lang) })}</T> : null}
          {i.instalments.map((p) => <Row key={p.intentId} style={{ justifyContent: "space-between" }}><T variant="small">{formatMinor(p.amountMinor, p.currency, lang)}</T><Badge tone={dentalPaid(p.status) ? "success" : "ocean"} label={t(`pay.status.${p.status}`, { defaultValue: t("pay.status.PROCESSING") })} /></Row>)}
          {i.payableMinor > 0 ? <Button small icon="card" title={t("dentalPay.pay")} onPress={() => open(i)} testID={`dental-pay-${i.invoiceId}`} /> : <T variant="small" muted>{t("dentalPay.allStarted")}</T>}
        </Card>))}
      <Sheet visible={!!inv} onClose={() => setInv(null)} title={t("dentalPay.sheetTitle")} testID="dental-pay-sheet"
        footer={<Button testID="dental-pay-confirm" icon="lock" title={t("pay.payNow")} disabled={!method || !amt.ok} loading={start.isPending} onPress={pay} />}>
        {inv ? (<>
          {err ? <Banner tone="warning" body={err} testID="dental-pay-error" /> : null}
          <T>{t("dentalPay.payable", { amount: formatMinor(inv.payableMinor, inv.currency, lang) })}</T>
          <Field label={t("dentalPay.amount")} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" testID="dental-pay-amount" />
          {!amt.ok && amount.trim() ? <T variant="small" muted testID="dental-pay-amount-invalid">{t("dentalPay.amountInvalid")}</T> : null}
          <T variant="label" muted>{t("pay.methodsTitle")}</T>
          <Row style={{ flexWrap: "wrap" }}>{DENTAL_PAY_METHODS.map((m) => <Chip key={m} testID={`dental-pay-method-${m}`} selected={method === m} label={t(`pay.family.${m}`)} onPress={() => setMethod(m)} />)}</Row>
          <T variant="caption" muted>{t("pay.secureNote")}</T>
        </>) : null}
      </Sheet>
    </View>
  );
}
