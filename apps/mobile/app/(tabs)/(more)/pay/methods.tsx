import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Banner, Button, Card, Row, Screen, Sheet, T } from "@/components/ui";
import { formatDayLong } from "@/lib/format";
import { formatMinor } from "@/modules/pay/money";
import { isFeatureOff, useRefunds, useRevokeSaved, useSavedMethods, type SavedMethod } from "@/modules/pay/api";

/** Saved payment methods: brand, last four digits and expiry only (no card number or provider token ever reaches the app). Revoking stops future charges. */
function Body() {
  const { t, i18n } = useTranslation(); const lang = i18n.language;
  const q = useSavedMethods(); const refunds = useRefunds(!q.error); const revoke = useRevokeSaved();
  const [target, setTarget] = useState<SavedMethod | null>(null); const [msg, setMsg] = useState<string | null>(null);
  if (isFeatureOff(q.error)) return <Screen testID="pay-saved"><UnavailableState featureKey="KX_PAY_ORCHESTRATION" scope="GATE" /></Screen>;
  return (
    <>
      <Screen testID="pay-saved" style={{ gap: 12 }}>
        <T muted>{t("pay.savedHint")}</T>
        {msg ? <Banner tone="success" body={msg} testID="pay-saved-message" /> : null}
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !q.data?.savedMethods.length ? <Card><T testID="pay-saved-none">{t("pay.savedNone")}</T></Card> : q.data.savedMethods.map((s) => (
          <Card key={s.id} style={{ gap: 6 }} testID={`pay-saved-card-${s.id}`}>
            <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{s.brand ?? t(`pay.family.${s.methodFamily ?? "card"}`, { defaultValue: "" })} •••• {s.last4 ?? ""}</T>{s.expMonth && s.expYear ? <T variant="small" muted forceLatin>{String(s.expMonth).padStart(2, "0")}/{String(s.expYear).slice(-2)}</T> : null}</Row>
            {s.status === "ACTIVE" ? <Button small variant="secondary" icon="trash" title={t("pay.revoke")} onPress={() => setTarget(s)} testID={`pay-revoke-${s.id}`} /> : <T variant="small" muted>{t(`pay.savedStatus.${s.status}`, { defaultValue: s.status })}</T>}
          </Card>))}
        <T variant="h2" accessibilityRole="header">{t("pay.refundsTitle")}</T>
        {refunds.isLoading ? <LoadingState /> : !refunds.data?.refunds.length ? <T muted testID="pay-no-refunds">{t("pay.noRefunds")}</T> : refunds.data.refunds.map((r) => (
          <Card key={r.id} style={{ gap: 4 }} testID={`pay-refund-${r.id}`}>
            <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{formatMinor(r.amountMinor, r.currency, lang)}</T><T variant="small" testID={`pay-refund-status-${r.id}`}>{t(`pay.refund.${r.status}`, { defaultValue: t("pay.refund.PENDING") })}</T></Row>
            <T variant="small" muted>{t(`pay.subject.${r.subject?.kind ?? "OTHER"}`, { defaultValue: t("pay.subject.OTHER") })} · {formatDayLong(r.settledAt ?? r.requestedAt, lang)}</T>
          </Card>))}
      </Screen>
      <Sheet visible={!!target} onClose={() => setTarget(null)} title={t("pay.revokeTitle")} testID="pay-revoke-sheet"
        footer={<Row gap={10}><Button style={{ flex: 1 }} variant="secondary" title={t("common.cancel")} onPress={() => setTarget(null)} /><Button testID="pay-revoke-confirm" style={{ flex: 1 }} variant="danger" loading={revoke.isPending} title={t("pay.revoke")} onPress={() => target && revoke.mutate(target.id, { onSuccess: () => { setTarget(null); setMsg(t("pay.revoked")); }, onError: () => setTarget(null) })} /></Row>}>
        <T>{t("pay.revokeBody", { card: target ? `${target.brand ?? ""} •••• ${target.last4 ?? ""}` : "" })}</T>
      </Sheet>
    </>
  );
}
export default function PaySavedMethods() { return <RequireAuth><Body /></RequireAuth>; }
