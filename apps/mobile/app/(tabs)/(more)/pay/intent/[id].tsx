import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState } from "@/components/states";
import { Badge, Card, Row, Screen, T } from "@/components/ui";
import { formatDayLong } from "@/lib/format";
import { fulfilmentDecision } from "@/modules/pay/contract";
import { formatMinor } from "@/modules/pay/money";
import { usePayIntent, useRefunds } from "@/modules/pay/api";

/** One payment: its signed status and any refunds (full or partial; the server keeps the cumulative refund within what was captured). */
function Body() {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const { id = "" } = useLocalSearchParams<{ id: string }>();
  const q = usePayIntent(id); const refunds = useRefunds(id);
  if (q.isLoading) return <LoadingState />;
  if (q.error || !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const i = q.data; const d = fulfilmentDecision(i);
  return (
    <Screen testID="pay-intent-detail" style={{ gap: 12 }}>
      <Card style={{ gap: 6 }}>
        <Row style={{ justifyContent: "space-between" }}><T variant="h2" testID="pay-detail-amount">{formatMinor(i.amount.amountMinor, i.amount.currency, lang)}</T><Badge tone={d === "FULFIL" ? "success" : d === "DO_NOT_FULFIL" ? "danger" : "ocean"} label={t(`pay.status.${i.status}`, { defaultValue: t("pay.status.PROCESSING") })} /></Row>
        {i.createdAt ? <T variant="small" muted>{formatDayLong(i.createdAt, lang)}</T> : null}
        <T variant="caption" muted forceLatin selectable>{i.id}</T>
      </Card>
      <T variant="h2" accessibilityRole="header">{t("pay.refundsTitle")}</T>
      {refunds.isLoading ? <LoadingState /> : !refunds.data?.items.length ? <T muted testID="pay-no-refunds">{t("pay.noRefunds")}</T> : refunds.data.items.map((r) => (
        <Card key={r.id} style={{ gap: 4 }} testID={`pay-refund-${r.id}`}>
          <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{formatMinor(r.amountMinor, r.currency, lang)}</T><Badge tone={r.status === "SUCCEEDED" ? "success" : r.status === "FAILED" ? "danger" : "warning"} label={t(`pay.refund.${r.status}`, { defaultValue: r.status })} /></Row>
          {r.createdAt ? <T variant="small" muted>{formatDayLong(r.createdAt, lang)}</T> : null}
          {r.status === "PENDING" ? <T variant="small" muted>{t("pay.refund.pendingHint")}</T> : null}
        </Card>))}
    </Screen>
  );
}
export default function PayIntentScreen() { return <RequireAuth><Body /></RequireAuth>; }
