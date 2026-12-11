import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState } from "@/components/states";
import { Badge, Banner, Button, Card, Row, Screen, T } from "@/components/ui";
import { money, SC, useGet, type CaseWorkspace } from "@/modules/surgery/api";
import { useConfirmedAct } from "@/modules/surgery/ui";

function Body() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useGet<CaseWorkspace>(id ? `${SC}/cases/${encodeURIComponent(id)}/workspace` : null);
  const { run, busy } = useConfirmedAct();
  if (q.isLoading) return <LoadingState />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const w = q.data;
  const show = (code: string) => w.states?.[lang.startsWith("ar") ? "ar" : "en"]?.[code] ?? t(`surgery.status.${code}`, { defaultValue: code });
  const patient = w.viewerRole === "patient";
  const line = (label: string, value: string) => <Row style={{ justifyContent: "space-between" }}><T muted style={{ flex: 1 }}>{label}</T><T weight="semibold">{value}</T></Row>;
  return (
    <Screen testID="surgery-case" style={{ gap: 12 }}>
      <Banner tone="warning" body={w.emergencyNote ?? t("surgery.emergency")} />
      <Card style={{ gap: 8 }}>
        {line(t("surgery.journey"), show(w.case.journeyStatus))}
        {line(t("surgery.readiness"), show(w.case.medicalReadiness))}
        {line(t("surgery.consent"), t(w.case.clinicalConsentRecorded ? "surgery.yes" : "surgery.no"))}
      </Card>
      <T variant="h2" accessibilityRole="header">{t("surgery.quotations")}</T>
      {w.quotations?.length ? w.quotations.map((o) => (
        <Card key={o.quotationId} testID={`quote-${o.quotationId}`} style={{ gap: 8 }}>
          <Row style={{ justifyContent: "space-between" }}><T variant="h2">{money(o.patientPayableMinor, o.currency, lang)}</T><Badge label={show(o.status)} /></Row>
          {patient && o.status === "ISSUED" ? (
            <>
              <Button testID={`accept-${o.quotationId}`} title={t("surgery.accept")} disabled={busy} onPress={() => run({ title: t("surgery.accept"), body: t("surgery.acceptConfirm") }, { path: `${SC}/quotations/${encodeURIComponent(o.quotationId)}/accept` })} />
              <Button testID={`decline-${o.quotationId}`} variant="ghost" title={t("surgery.decline")} disabled={busy} onPress={() => run({ title: t("surgery.decline"), body: t("surgery.declineConfirm") }, { path: `${SC}/quotations/${encodeURIComponent(o.quotationId)}/decline` })} />
            </>
          ) : null}
        </Card>
      )) : <T muted>{t("surgery.noQuotes")}</T>}
      {w.travel?.length ? (
        <Card style={{ gap: 6 }}>
          <T variant="h2" accessibilityRole="header">{t("surgery.travel")}</T>
          {w.travel.map((r) => <T key={r.id}>{show(r.kind)} · {show(r.status)}</T>)}
        </Card>
      ) : null}
      {patient ? <Button testID="complication" variant="danger" icon="alert" title={t("surgery.complication")} disabled={busy} onPress={() => run({ title: t("surgery.complication"), body: t("surgery.complicationConfirm") }, { path: `${SC}/cases/${encodeURIComponent(id)}/complication` })} /> : null}
      <T variant="caption" muted>{t("surgery.quoteNotConsent")}</T>
    </Screen>
  );
}
export default function SurgeryCase() { return <RequireAuth><Body /></RequireAuth>; }
