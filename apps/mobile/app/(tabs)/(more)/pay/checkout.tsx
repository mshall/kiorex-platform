import { useMemo, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Banner, Button, Card, Chip, Row, Screen, T } from "@/components/ui";
import ActionView from "@/modules/pay/ActionView";
import { fulfilmentDecision } from "@/modules/pay/contract";
import { formatMinor } from "@/modules/pay/money";
import { PAY_FLAG, usePayEnabled, idempotencyKey, payErrorKey, useCreateIntent, usePayIntent, usePayMethods, useSavedMethods, type PaySubjectType } from "@/modules/pay/api";

const SUBJECTS: readonly PaySubjectType[] = ["BOOKING", "IMAGING_BOOKING", "DENTAL_INVOICE", "LAB_BOOKING", "PHARMACY_ORDER", "HOME_VISIT"];

/** Kiorly Pay checkout (WS5): methods come from the capability API, the server returns the standard next action, and the result is only what the signed status says. */
function Body() {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const ar = lang.startsWith("ar"); const router = useRouter();
  const p = useLocalSearchParams<{ subjectType?: string; subjectId?: string; title?: string }>();
  const subjectType = (SUBJECTS as readonly string[]).includes(String(p.subjectType)) ? (p.subjectType as PaySubjectType) : null;
  const subjectId = String(p.subjectId ?? "");
  const flag = usePayEnabled();
  const methods = usePayMethods(subjectType ?? "BOOKING", subjectId, !!subjectType && flag.enabled);
  const saved = useSavedMethods(!!subjectType && flag.enabled);
  const create = useCreateIntent();
  const [choice, setChoice] = useState<{ method?: string; savedMethodId?: string } | null>(null);
  const [intentId, setIntentId] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const key = useMemo(() => idempotencyKey(subjectId), [subjectId, choice]); // eslint-disable-line react-hooks/exhaustive-deps
  const intent = usePayIntent(intentId);
  const view = intent.data ?? create.data;

  if (!subjectType || !subjectId) return <Screen testID="pay-checkout"><Banner tone="warning" body={t("pay.noSubject")} /></Screen>;
  if (flag.isLoading) return <LoadingState />;
  if (!flag.enabled) return <Screen testID="pay-checkout"><UnavailableState featureKey={PAY_FLAG} scope="GATE" /></Screen>;

  const start = () => {
    if (!choice) return; setErr(null);
    create.mutate({ subject: { type: subjectType, id: subjectId }, ...choice, returnUrl: "kiorex://pay/return", key }, {
      onSuccess: (i) => setIntentId(i.id),
      onError: (e) => setErr(t(`pay.err.${payErrorKey(e instanceof ApiError ? e.code : null)}`)),
    });
  };
  const reset = () => { setIntentId(null); setChoice(null); create.reset(); };
  const decision = view ? fulfilmentDecision(view) : null;
  const methodName = (m: { label: { en: string; ar: string } }) => (ar ? m.label.ar : m.label.en);

  return (
    <Screen testID="pay-checkout" style={{ gap: 12 }} footer={!view ? <Button testID="pay-start" icon="lock" disabled={!choice} loading={create.isPending} title={t("pay.payNow")} onPress={start} /> : undefined}>
      {p.title ? <T variant="h2" accessibilityRole="header">{p.title}</T> : null}
      {err ? <Banner tone="warning" body={err} testID="pay-error" /> : null}
      {!view ? (<>
        <T muted>{t("pay.chooseHint")}</T>
        {saved.data?.items.length ? (<>
          <T variant="label" muted>{t("pay.savedTitle")}</T>
          <Row style={{ flexWrap: "wrap" }}>{saved.data.items.map((s) => <Chip key={s.id} testID={`pay-saved-${s.id}`} icon="card" selected={choice?.savedMethodId === s.id} label={`${s.brand} •••• ${s.last4}`} onPress={() => setChoice({ savedMethodId: s.id })} />)}</Row>
        </>) : null}
        <T variant="label" muted>{t("pay.methodsTitle")}</T>
        {methods.isLoading ? <LoadingState /> : methods.error ? <ErrorState error={methods.error} onRetry={() => void methods.refetch()} /> : !methods.data?.methods.length ? <Card><T testID="pay-no-methods">{t("pay.err.NO_METHOD_AVAILABLE")}</T></Card> : (
          <View style={{ gap: 8 }}>{methods.data.methods.map((m) => { const id = m.id ?? m.family; return (
            <Chip key={id} testID={`pay-method-${id}`} selected={choice?.method === id} label={methodName(m)} icon={m.family === "card" ? "card" : m.family === "qr" ? "scan" : m.family === "cash_reference" || m.family === "offline_cash" ? "file" : "card"} onPress={() => setChoice({ method: id })} />); })}</View>)}
        <T variant="caption" muted>{t("pay.secureNote")}</T>
      </>) : (<>
        <Card style={{ gap: 6 }} testID="pay-intent">
          <Row style={{ justifyContent: "space-between" }}><T weight="semibold" testID="pay-intent-amount">{formatMinor(view.amount.amountMinor, view.amount.currency, lang)}</T><Badge testID="pay-intent-status" tone={decision === "FULFIL" ? "success" : decision === "DO_NOT_FULFIL" ? "danger" : "ocean"} label={t(`pay.status.${view.status}`, { defaultValue: t("pay.status.PROCESSING") })} /></Row>
          {decision === "FULFIL" ? <Banner tone="success" testID="pay-done" body={t("pay.done")} /> : decision === "DO_NOT_FULFIL" ? <Banner tone="danger" testID="pay-failed" body={t("pay.failed")} /> : null}
        </Card>
        {decision === "WAIT" ? <ActionView action={view.nextAction} onReturn={() => void intent.refetch()} onChooseAnother={reset} /> : null}
        {decision === "DO_NOT_FULFIL" ? <Button variant="secondary" title={t("pay.chooseAnother")} onPress={reset} testID="pay-retry" /> : null}
        {decision === "FULFIL" ? <Button title={t("pay.viewReceipt")} onPress={() => router.replace({ pathname: "/pay/intent/[id]", params: { id: view.id } } as never)} testID="pay-view" /> : null}
      </>)}
    </Screen>
  );
}
export default function PayCheckout() { return <RequireAuth><Body /></RequireAuth>; }
