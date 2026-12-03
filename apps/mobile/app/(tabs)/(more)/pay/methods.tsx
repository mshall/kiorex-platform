import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Banner, Button, Card, Row, Screen, Sheet, T } from "@/components/ui";
import { PAY_FLAG, usePayEnabled, useRevokeSaved, useSavedMethods, type SavedMethod } from "@/modules/pay/api";

/** Saved payment methods: brand, last four digits and expiry only (no card number or provider token ever reaches the app). Revoking stops future charges. */
function Body() {
  const { t } = useTranslation(); const flag = usePayEnabled();
  const q = useSavedMethods(flag.enabled); const revoke = useRevokeSaved();
  const [target, setTarget] = useState<SavedMethod | null>(null); const [msg, setMsg] = useState<string | null>(null);
  if (flag.isLoading) return <LoadingState />;
  if (!flag.enabled) return <Screen testID="pay-saved"><UnavailableState featureKey={PAY_FLAG} scope="GATE" /></Screen>;
  return (
    <>
      <Screen testID="pay-saved" style={{ gap: 12 }}>
        <T muted>{t("pay.savedHint")}</T>
        {msg ? <Banner tone="success" body={msg} testID="pay-saved-message" /> : null}
        {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !q.data?.items.length ? <Card><T testID="pay-saved-none">{t("pay.savedNone")}</T></Card> : q.data.items.map((s) => (
          <Card key={s.id} style={{ gap: 6 }} testID={`pay-saved-card-${s.id}`}>
            <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{s.brand} •••• {s.last4}</T>{s.expMonth && s.expYear ? <T variant="small" muted forceLatin>{String(s.expMonth).padStart(2, "0")}/{String(s.expYear).slice(-2)}</T> : null}</Row>
            <Button small variant="secondary" icon="trash" title={t("pay.revoke")} onPress={() => setTarget(s)} testID={`pay-revoke-${s.id}`} />
          </Card>))}
      </Screen>
      <Sheet visible={!!target} onClose={() => setTarget(null)} title={t("pay.revokeTitle")} testID="pay-revoke-sheet"
        footer={<Row gap={10}><Button style={{ flex: 1 }} variant="secondary" title={t("common.cancel")} onPress={() => setTarget(null)} /><Button testID="pay-revoke-confirm" style={{ flex: 1 }} variant="danger" loading={revoke.isPending} title={t("pay.revoke")} onPress={() => target && revoke.mutate(target.id, { onSuccess: () => { setTarget(null); setMsg(t("pay.revoked")); }, onError: () => setTarget(null) })} /></Row>}>
        <T>{t("pay.revokeBody", { card: target ? `${target.brand} •••• ${target.last4}` : "" })}</T>
      </Sheet>
    </>
  );
}
export default function PaySavedMethods() { return <RequireAuth><Body /></RequireAuth>; }
