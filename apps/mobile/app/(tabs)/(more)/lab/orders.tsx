import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Button, Card, Row, Screen, T } from "@/components/ui";
import { formatDayLong } from "@/lib/format";
import { useLabOrders } from "@/modules/diagnostics/api";

/** Electronic lab orders (ADR-103): the patient chooses the lab; nothing is booked or charged automatically. */
function Body() {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const q = useLabOrders(); const off = q.error instanceof ApiError && q.error.isFeatureDisabled;
  return (
    <Screen testID="lab-orders" style={{ gap: 12 }}>
      <T muted>{t("dx.orders.hint")}</T>
      {q.isLoading ? <LoadingState /> : off ? <UnavailableState featureKey={(q.error as ApiError).featureKey} scope={(q.error as ApiError).details?.scope as string | undefined} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !q.data?.length ? <Card><T>{t("dx.orders.none")}</T></Card> : q.data.map((o) => (
        <Card key={o.id} testID="lab-order" style={{ gap: 6 }}>
          <Row style={{ justifyContent: "space-between" }}><Badge label={t(`dx.orders.status.${o.status}`)} tone={o.status === "ISSUED" ? "success" : "muted"} /><T variant="caption" muted forceLatin>{o.labOrderId}</T></Row>
          {o.tests.map((x) => <T key={x.code} variant="small">{lang.startsWith("ar") ? x.nameAr ?? x.nameEn : x.nameEn}</T>)}
          <T variant="small" muted>{t("dx.orders.by", { name: (lang.startsWith("ar") ? o.prescriber.nameAr : o.prescriber.name) ?? o.prescriber.name ?? "" })}{o.validUntil ? ` · ${t("dx.orders.validUntil", { date: formatDayLong(o.validUntil, lang) })}` : ""}</T>
          {o.status === "ISSUED" ? <Button testID="order-compare" small title={t("dx.orders.compare")} onPress={() => router.push({ pathname: "/lab/compare", params: { orderId: o.id } })} /> : null}
        </Card>))}
    </Screen>
  );
}
export default function LabOrdersScreen() { return <RequireAuth><Body /></RequireAuth>; }
