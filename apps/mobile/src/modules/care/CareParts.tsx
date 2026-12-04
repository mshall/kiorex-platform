import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { Badge, Banner, Button, Card, Row, Sheet, T } from "@/components/ui";
import { formatDay, formatDayLong, formatMoney, formatTime } from "@/lib/format";
import { useTheme } from "@/theme";
import { adherenceTone, careErrorKey, loc, sessionsText, useAcceptPlan, useReleaseCare, useTickExercise, type CareBooking, type CarePlan, type CareProgramme, type FormDue, type PerProvider } from "./api";

const money = (minor: number, lang: string) => formatMoney(minor / 100, lang);
export function CareError({ error, testID = "care-error" }: { error: unknown; testID?: string }) {
  const { t } = useTranslation();
  if (!error) return null;
  return <Banner tone="danger" body={t(`care.errors.${careErrorKey(error instanceof ApiError ? error.code : undefined)}`)} testID={testID} />;
}
function Unavailable({ name, code }: { name: string; code: string }) {
  const { t } = useTranslation();
  return <T variant="small" muted testID="care-provider-unavailable">{code === "NOT_YET_AVAILABLE" ? t("care.notYet", { provider: name }) : code === "FEATURE_DISABLED" ? `${name}: ${t("care.errors.OFF")}` : t("care.unavailable", { provider: name })}</T>;
}

export function Bookings({ items }: { items: CareBooking[] }) {
  const { t, i18n } = useTranslation();
  const release = useReleaseCare();
  const [target, setTarget] = useState<CareBooking | null>(null);
  if (!items.length) return <T muted testID="care-bookings-none">{t("care.bookings.none")}</T>;
  return (
    <>
      {items.map((b) => (
        <Card key={b.id} testID="care-booking" style={{ gap: 6 }}>
          <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}><T weight="semibold" style={{ flexShrink: 1 }}>{b.serviceName}</T><Badge label={t(b.status === "CONFIRMED" ? "care.bookings.confirmed" : "care.bookings.held")} tone={b.status === "CONFIRMED" ? "success" : "warning"} /></Row>
          <T variant="small" muted>{b.providerName}</T>
          <T variant="small">{formatDayLong(b.startsAt, i18n.language)} · {formatTime(b.startsAt, i18n.language)}</T>
          <Button small variant="secondary" testID="care-booking-cancel" title={t("care.bookings.cancel")} accessibilityLabel={`${t("care.bookings.cancel")}: ${b.serviceName}`} onPress={() => setTarget(b)} />
        </Card>
      ))}
      <Sheet visible={!!target} onClose={() => setTarget(null)} title={t("care.bookings.cancelTitle")} testID="care-cancel-sheet"
        footer={<Row gap={10}><Button style={{ flex: 1 }} variant="secondary" title={t("care.bookings.keep")} onPress={() => setTarget(null)} /><Button testID="care-cancel-confirm" style={{ flex: 1 }} variant="danger" title={t("care.bookings.cancel")} loading={release.isPending} onPress={() => target && release.mutate(target.id, { onSuccess: () => setTarget(null) })} /></Row>}>
        <T>{t("care.bookings.cancelBody", { provider: target?.providerName ?? "" })}</T>
        <CareError error={release.error} />
      </Sheet>
    </>
  );
}

export function Forms({ items, onOpen }: { items: PerProvider<{ forms: FormDue[] }>[]; onOpen: (providerId: string, templateRef: string) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const rows = items.flatMap((p) => (p.unavailable ? [] : (p.forms ?? []).map((f) => ({ p, f }))));
  return (
    <>
      {items.filter((p) => p.unavailable).map((p) => <Unavailable key={p.providerId} name={p.providerName} code={p.unavailable!} />)}
      {!rows.length && !items.some((p) => p.unavailable) ? <T muted testID="care-forms-none">{t("care.forms.none")}</T> : null}
      {rows.map(({ p, f }) => (
        <Card key={p.providerId + f.templateRef} testID="care-form-due" style={{ gap: 6 }}>
          <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}><T weight="semibold" style={{ flexShrink: 1 }}>{loc(lang, f.title, f.titleAr)}</T><Badge label={t(`care.forms.reason.${f.reason}`)} tone="ocean" /></Row>
          <T variant="small" muted>{p.providerName}</T>
          {f.lastSubmittedAt ? <T variant="caption" muted>{t("care.forms.lastDone", { date: formatDay(f.lastSubmittedAt, lang) })}</T> : null}
          {f.trend && f.trend.points.length ? <T variant="small" testID="care-score-change">{t("care.forms.scores")}: {f.trend.points.map((x) => `${x.score}/${x.max}`).join(" → ")}{f.trend.change !== null ? ` · ${f.trend.change === 0 ? t("care.forms.same") : f.trend.improved ? t("care.forms.better", { n: Math.abs(f.trend.change) }) : t("care.forms.worse", { n: Math.abs(f.trend.change) })}` : ""}</T> : null}
          <Button small testID="care-form-open" variant={f.lastSubmittedAt ? "secondary" : "primary"} title={t(f.lastSubmittedAt ? "care.forms.again" : "care.forms.fill")} onPress={() => onOpen(p.providerId, f.templateRef)} />
        </Card>
      ))}
    </>
  );
}

function PlanCard({ p, providerId, providerName, dependantId }: { p: CarePlan; providerId: string; providerName: string; dependantId?: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const accept = useAcceptPlan();
  const s = sessionsText(p.sessions);
  const total = p.estimate.patientShareMinor ?? p.estimate.totalMinor;
  return (
    <Card testID="care-plan" style={{ gap: 8 }}>
      <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}><T weight="semibold" style={{ flexShrink: 1 }}>{loc(lang, p.title, p.titleAr)}</T><Badge testID="care-plan-state" label={t(`care.plans.state.${p.state}`, { defaultValue: p.state })} tone={p.state === "PRESENTED" ? "warning" : p.state === "ACCEPTED" || p.state === "COMPLETED" ? "success" : "ocean"} /></Row>
      <T variant="small" muted>{providerName}</T>
      {s ? <View testID="care-plan-sessions" accessible accessibilityLabel={t("care.plans.sessionsLeft", { left: s.left, planned: s.planned })} style={{ gap: 4 }}>
        <T variant="small">{t("care.plans.sessionsLeft", { left: s.left, planned: s.planned })}</T>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" }}><View style={{ height: 8, width: `${s.pct}%`, backgroundColor: colors.ink }} /></View>
      </View> : null}
      {p.phases.length > 1 ? p.phases.map((ph) => <T key={ph.phase} variant="small">{t("care.plans.phase", { n: ph.phase })} · {loc(lang, ph.title, ph.titleAr)}</T>) : null}
      <T weight="semibold" testID="care-plan-total">{t("care.plans.yourShare")}: {total === null ? t("care.plans.unpriced") : money(total, lang)}</T>
      {p.estimate.validUntil ? <T variant="caption" muted>{t("care.plans.validUntil", { date: formatDay(p.estimate.validUntil, lang) })}</T> : null}
      {p.state === "PRESENTED" ? (p.acceptable === "OK"
        ? <Button testID="care-plan-accept" small icon="check" title={t("care.plans.accept")} onPress={() => { accept.reset(); setOpen(true); }} />
        : p.acceptable !== "NOT_PRESENTED" ? <T variant="small" muted testID="care-plan-why">{t(`care.plans.why.${p.acceptable}`)}</T> : null) : null}
      <Sheet visible={open} onClose={() => setOpen(false)} title={t("care.plans.acceptTitle")} testID="care-accept-sheet"
        footer={<Row gap={10}><Button style={{ flex: 1 }} variant="secondary" title={t("care.bookings.keep")} onPress={() => setOpen(false)} /><Button testID="care-accept-confirm" style={{ flex: 1 }} title={t("care.plans.acceptCta")} loading={accept.isPending} onPress={() => accept.mutate({ providerId, planRef: p.planRef, planVersion: p.version, estimateSha256: p.estimateSha256, dependantId }, { onSuccess: () => setOpen(false) })} /></Row>}>
        <T weight="semibold">{loc(lang, p.title, p.titleAr)} · {total === null ? t("care.plans.unpriced") : money(total, lang)}</T>
        {p.estimate.lines.map((l) => <T key={l.code} variant="small">{loc(lang, l.label, l.labelAr)} × {l.quantity}{l.unitMinor !== null ? ` · ${money(l.unitMinor * l.quantity, lang)}` : ""}</T>)}
        {p.acceptanceWording ? <T testID="care-accept-wording">{loc(lang, p.acceptanceWording.text, p.acceptanceWording.textAr)}</T> : null}
        <CareError error={accept.error} />
      </Sheet>
    </Card>
  );
}
export function Plans({ items, dependantId }: { items: PerProvider<{ plans: CarePlan[] }>[]; dependantId?: string }) {
  const { t } = useTranslation();
  const rows = items.flatMap((p) => (p.unavailable ? [] : (p.plans ?? []).map((plan) => ({ p, plan }))));
  return (
    <>
      {items.filter((p) => p.unavailable).map((p) => <Unavailable key={p.providerId} name={p.providerName} code={p.unavailable!} />)}
      {!rows.length && !items.some((p) => p.unavailable) ? <T muted testID="care-plans-none">{t("care.plans.none")}</T> : null}
      {rows.map(({ p, plan }) => <PlanCard key={p.providerId + plan.planRef} p={plan} providerId={p.providerId} providerName={p.providerName} dependantId={dependantId} />)}
    </>
  );
}

function ProgrammeCard({ p, providerId, dependantId }: { p: CareProgramme; providerId: string; dependantId?: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const tick = useTickExercise();
  const a = p.adherence;
  const tone = adherenceTone(a.rate);
  return (
    <Card testID="care-programme" style={{ gap: 8 }}>
      <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}><T weight="semibold" style={{ flexShrink: 1 }}>{loc(lang, p.title, p.titleAr)}</T><Badge testID="care-adherence" label={a.rate === null ? t("care.hep.noRate") : `${t("care.hep.adherence")}: ${t("care.hep.rate", { rate: a.rate })}`} tone={tone === "neutral" ? "muted" : tone} /></Row>
      {!p.today.length ? <T variant="small" muted>{t("care.hep.nothingToday")}</T> : p.today.map(({ exercise: e, due, done }) => (
        <Card key={e.ref} testID="care-exercise" style={{ gap: 4 }}>
          <T weight="semibold">{loc(lang, e.name, e.nameAr)}</T>
          <T variant="small" muted>{e.reps ? t("care.hep.sets", { sets: e.sets, reps: e.reps }) : e.holdSeconds ? t("care.hep.hold", { n: e.holdSeconds }) : ""} · {t("care.hep.perDay", { n: e.perDay })}{e.notes ? ` · ${loc(lang, e.notes, e.notesAr)}` : ""}</T>
          <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
            <T variant="small" testID="care-exercise-done">{t("care.hep.done", { done, due })}</T>
            {done >= due ? <Badge label={t("care.hep.allDone")} tone="success" /> : <Button small testID="care-exercise-tick" icon="check" title={t("care.hep.tick")} accessibilityLabel={`${t("care.hep.tick")}: ${e.name}`} loading={tick.isPending} onPress={() => tick.mutate({ providerId, programmeRef: p.programmeRef, date: p.date, exerciseRef: e.ref, done: 1, dependantId })} />}
          </Row>
        </Card>
      ))}
      <CareError error={tick.error} />
    </Card>
  );
}
export function Programmes({ items, dependantId }: { items: PerProvider<{ programmes: CareProgramme[] }>[]; dependantId?: string }) {
  const { t } = useTranslation();
  const rows = items.flatMap((p) => (p.unavailable ? [] : (p.programmes ?? []).map((g) => ({ p, g }))));
  return (
    <>
      {items.filter((p) => p.unavailable).map((p) => <Unavailable key={p.providerId} name={p.providerName} code={p.unavailable!} />)}
      {!rows.length && !items.some((p) => p.unavailable) ? <T muted testID="care-hep-none">{t("care.hep.none")}</T> : null}
      {rows.map(({ p, g }) => <ProgrammeCard key={p.providerId + g.programmeRef} p={g} providerId={p.providerId} dependantId={dependantId} />)}
    </>
  );
}
