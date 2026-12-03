import { useState } from "react";
import InvoicesSection from "@/modules/dental/InvoicesSection";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Banner, Button, Card, Field, Row, Screen, Sheet, T } from "@/components/ui";
import { formatDay, formatDayLong, formatMoney, formatTime } from "@/lib/format";
import { cleanCode, linkErrorKey, linkFormValid, nextVisit, planProgress, showTotal, sortPlans, useDentalHome, useLinkDental, useRequestDentalVisit, useUnlinkDental, type DentalClinicHome, type DentalPlan } from "@/modules/dental/api";

function PlanCard({ p }: { p: DentalPlan }) {
  const { t, i18n } = useTranslation(); const pr = planProgress(p);
  return (
    <Card testID="dental-plan" style={{ gap: 8 }}>
      <Row style={{ justifyContent: "space-between" }}><Badge label={t(`dentalCare.planState.${p.state}`, { defaultValue: p.state })} tone={p.state === "PRESENTED" ? "warning" : p.state === "COMPLETED" ? "success" : "ocean"} testID="dental-plan-state" /><T variant="small" muted>{t("dentalCare.progress", { done: pr.done, total: pr.total })}</T></Row>
      {p.phases.map((ph) => (
        <Card key={ph.phase} style={{ gap: 4 }}>
          <T weight="semibold">{t("dentalCare.phase", { n: ph.phase })}</T>
          {ph.items.map((i) => <T key={i.id} variant="small">{t(`dentalCare.proc.${i.procedureCode}`, { defaultValue: i.procedureCode })}{i.tooth ? ` · ${t("dentalCare.tooth", { n: i.tooth })}` : ""}{i.priceMinor !== null ? ` · ${formatMoney(i.priceMinor / 100, i18n.language)}` : ""} · {t(`dentalCare.itemState.${i.status}`, { defaultValue: i.status })}</T>)}
        </Card>
      ))}
      {showTotal(p) ? <T weight="semibold" testID="dental-plan-total">{t("dentalCare.total")}: {formatMoney((p.totalMinor ?? 0) / 100, i18n.language)}</T> : <T variant="small" muted>{t("dentalCare.priceNote")}</T>}
      <T variant="caption" muted>{t("dentalCare.planNote")}</T>
    </Card>
  );
}

function ClinicCard({ h, onUnlink }: { h: DentalClinicHome; onUnlink: (h: DentalClinicHome) => void }) {
  const { t, i18n } = useTranslation(); const req = useRequestDentalVisit(); const [sent, setSent] = useState<"sent" | "again" | null>(null); const nv = nextVisit(h);
  return (
    <Card testID="dental-clinic" style={{ gap: 10 }}>
      <T variant="h2">{h.clinic.name}</T>
      {h.unavailable ? <Banner tone="warning" body={t("dentalCare.clinicDown")} testID="dental-clinic-down" /> : null}
      {nv ? <T testID="dental-next-visit">{t("dentalCare.nextVisit")}: {formatDayLong(nv.start, i18n.language)} · {formatTime(nv.start, i18n.language)}</T> : <T muted>{t("dentalCare.noVisit")}</T>}
      {h.recalls.map((r) => <T key={r.id} variant="small" muted testID="dental-recall">{t(`dentalCare.recall.${r.kind}`, { defaultValue: r.kind })} · {t("dentalCare.dueOn", { date: formatDay(r.dueOn, i18n.language) })}</T>)}
      {sortPlans(h.plans).map((p) => <PlanCard key={p.id} p={p} />)}
      {!h.unavailable ? <InvoicesSection linkId={h.linkId} /> : null}
      {sent ? <Banner tone="success" body={t(sent === "again" ? "dentalCare.requestAgain" : "dentalCare.requestSent")} testID="dental-request-result" /> : null}
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        <Button testID="dental-request" small icon="calendarPlus" title={t("dentalCare.request")} loading={req.isPending} disabled={!!h.unavailable} onPress={() => req.mutate(h.linkId, { onSuccess: (r) => setSent(r.duplicate ? "again" : "sent") })} />
        <Button testID="dental-unlink" small variant="secondary" title={t("dentalCare.unlink")} onPress={() => onUnlink(h)} />
      </Row>
      {req.isError ? <Banner tone="danger" body={t("dentalCare.requestFailed")} testID="dental-request-error" /> : null}
    </Card>
  );
}

function Body() {
  const { t } = useTranslation(); const q = useDentalHome(); const link = useLinkDental(); const unlink = useUnlinkDental();
  const [open, setOpen] = useState(false); const [orgRef, setOrgRef] = useState(""); const [code, setCode] = useState(""); const [target, setTarget] = useState<DentalClinicHome | null>(null);
  const off = q.error instanceof ApiError && q.error.isFeatureDisabled;
  const items = q.data?.items ?? [];
  const err = link.error instanceof ApiError ? link.error : null;
  return (
    <>
      <Screen testID="dental-care" style={{ gap: 12 }}>
        <T muted>{t("dentalCare.hint")}</T>
        <Banner tone="ink" body={t("dentalCare.privacy")} testID="dental-privacy" />
        {q.isLoading ? <LoadingState /> : off ? <UnavailableState featureKey={(q.error as ApiError).featureKey} scope={(q.error as ApiError).details?.scope as string | undefined} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
          <>
            {items.length === 0 ? <Card><T weight="semibold">{t("dentalCare.none")}</T><T muted>{t("dentalCare.noneHint")}</T></Card> : items.map((h) => <ClinicCard key={h.linkId} h={h} onUnlink={setTarget} />)}
            <Button testID="dental-link-open" icon="plus" title={t("dentalCare.link")} onPress={() => { link.reset(); setOpen(true); }} />
          </>
        )}
      </Screen>
      <Sheet visible={open} onClose={() => setOpen(false)} title={t("dentalCare.link")} testID="dental-link-sheet"
        footer={<Button testID="dental-link-save" title={t("dentalCare.linkSave")} loading={link.isPending} disabled={!linkFormValid(orgRef, code)} onPress={() => link.mutate({ orgRef, code: cleanCode(code) }, { onSuccess: () => { setOpen(false); setOrgRef(""); setCode(""); } })} />}>
        <T>{t("dentalCare.linkHelp")}</T>
        <Field label={t("dentalCare.clinicId")} value={orgRef} onChangeText={setOrgRef} autoCapitalize="none" testID="dental-orgref" />
        <Field label={t("dentalCare.code")} value={code} onChangeText={setCode} autoCapitalize="characters" testID="dental-code" />
        {err ? <Banner tone="danger" body={t(`dentalCare.linkError.${linkErrorKey(err.code)}`)} testID="dental-link-error" /> : null}
      </Sheet>
      <Sheet visible={!!target} onClose={() => setTarget(null)} title={t("dentalCare.unlinkTitle")} testID="dental-unlink-sheet"
        footer={<Row gap={10}><Button style={{ flex: 1 }} variant="secondary" title={t("appointment.keep")} onPress={() => setTarget(null)} /><Button testID="dental-unlink-confirm" style={{ flex: 1 }} variant="danger" title={t("dentalCare.unlink")} loading={unlink.isPending} onPress={() => target && unlink.mutate(target.linkId, { onSuccess: () => setTarget(null) })} /></Row>}>
        <T>{t("dentalCare.unlinkBody", { clinic: target?.clinic.name ?? "" })}</T>
      </Sheet>
    </>
  );
}
export default function DentalCareScreen() { return <RequireAuth><Body /></RequireAuth>; }
