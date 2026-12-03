import { useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState } from "@/components/states";
import { Badge, Banner, Card, Row, Screen, T } from "@/components/ui";
import { formatDayLong } from "@/lib/format";
import ActionView from "@/modules/pay/ActionView";
import { formatMinor } from "@/modules/pay/money";
import { actionFor, dentalPaid, dentalPayFinal, useDentalPayment, type DentalPayStart } from "@/modules/dental/pay";

/** One dental payment: the checkout action from the start answer (or the payment link), and the status as the server reads it (paid only from the gateway's signed callback). */
function Body() {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const qc = useQueryClient();
  const { linkId = "", intentId = "" } = useLocalSearchParams<{ linkId: string; intentId: string }>();
  const q = useDentalPayment(linkId, intentId);
  const start = qc.getQueryData<DentalPayStart>(["dental", "start", linkId, intentId]) ?? null;
  if (q.isLoading) return <LoadingState />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const p = q.data; const paid = dentalPaid(p.status); const final = dentalPayFinal(p.status);
  return (
    <Screen testID="dental-payment" style={{ gap: 12 }}>
      <Card style={{ gap: 6 }}>
        <Row style={{ justifyContent: "space-between" }}><T variant="h2" testID="dental-payment-amount">{formatMinor(p.amountMinor, p.currency, lang)}</T><Badge testID="dental-payment-status" tone={paid ? "success" : final ? "danger" : "ocean"} label={t(`pay.status.${p.status}`, { defaultValue: t("pay.status.PROCESSING") })} /></Row>
        <T variant="small" muted>{t(p.purpose === "PARTIAL" ? "dentalPay.partial" : "dentalPay.full")} · {formatDayLong(p.createdAt, lang)}</T>
        {paid ? <Banner tone="success" testID="dental-payment-done" body={t("pay.done")} /> : final && p.status !== "REFUNDED" ? <Banner tone="danger" body={t("pay.failed")} testID="dental-payment-failed" /> : null}
      </Card>
      {!final ? <ActionView action={actionFor(start, p)} onReturn={() => void q.refetch()} onChooseAnother={() => void q.refetch()} /> : null}
      {p.refunds.length ? (<>
        <T variant="h2" accessibilityRole="header">{t("pay.refundsTitle")}</T>
        {p.refunds.map((r) => <Card key={r.refundId} style={{ gap: 4 }} testID={`dental-refund-${r.refundId}`}><Row style={{ justifyContent: "space-between" }}><T weight="semibold">{formatMinor(r.amountMinor, p.currency, lang)}</T><T variant="small">{t(`pay.refund.${r.status === "REQUESTED" ? "PENDING" : r.status}`, { defaultValue: r.status })}</T></Row></Card>)}
      </>) : null}
    </Screen>
  );
}
export default function DentalPaymentScreen() { return <RequireAuth><Body /></RequireAuth>; }
