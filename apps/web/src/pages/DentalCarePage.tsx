import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarClock, CalendarPlus, Link2, Plus, ShieldCheck, TriangleAlert } from "lucide-react";
import { ToothIcon } from "@/components/icons/care";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError } from "@/api/errors";
import { CardSkeleton, ErrorState } from "@/components/states";
import { FormField, IconTile, PageHeader, StatusBanner, StatusChip, type Tone } from "@/components/kit";
import { cleanCode, linkErrorKey, linkFormValid, nextVisit, planProgress, showTotal, sortPlans, useDentalHome, useLinkDental, useRequestDentalVisit, useUnlinkDental, type DentalClinicHome, type DentalPlan } from "@/api/dental";
import { formatDate, formatDayLong, formatMinor, formatTime } from "@/lib/format";

const planTone = (s: string): Tone => (s === "PRESENTED" ? "warning" : s === "COMPLETED" ? "success" : "info");

function PlanCard({ p }: { p: DentalPlan }) {
  const { t, i18n } = useTranslation();
  const pr = planProgress(p);
  const lang = i18n.language;
  return (
    <div className="space-y-3 rounded-xl border p-4" data-testid="dental-plan">
      <div className="flex flex-wrap items-center justify-between gap-2"><StatusChip tone={planTone(p.state)} data-testid="dental-plan-state">{t(`dentalCare.planState.${p.state}`, { defaultValue: p.state })}</StatusChip><span className="text-sm text-muted-foreground">{t("dentalCare.progress", { done: pr.done, total: pr.total })}</span></div>
      {p.phases.map((ph) => (
        <div key={ph.phase} className="space-y-1.5">
          <h4 className="text-sm font-semibold">{t("dentalCare.phase", { n: ph.phase })}</h4>
          <ul className="divide-y text-sm">
            {ph.items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
                <span className="font-medium">{t(`dentalCare.proc.${i.procedureCode}`, { defaultValue: i.procedureCode })}{i.tooth ? <span className="text-muted-foreground"> · {t("dentalCare.tooth", { n: i.tooth })}</span> : null}</span>
                <span className="flex items-center gap-2 text-muted-foreground">{i.priceMinor !== null && <span className="kx-label-num text-foreground">{formatMinor(i.priceMinor, lang, p.currency)}</span>}<span>{t(`dentalCare.itemState.${i.status}`, { defaultValue: i.status })}</span></span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {showTotal(p) ? <p className="flex justify-between border-t pt-2 font-semibold" data-testid="dental-plan-total"><span>{t("dentalCare.total")}</span><span className="kx-label-num">{formatMinor(p.totalMinor ?? 0, lang, p.currency)}</span></p> : <p className="text-sm text-muted-foreground">{t("dentalCare.priceNote")}</p>}
      <p className="text-xs text-muted-foreground">{t("dentalCare.planNote")}</p>
    </div>
  );
}

function ClinicCard({ h, onUnlink }: { h: DentalClinicHome; onUnlink: (h: DentalClinicHome) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const req = useRequestDentalVisit();
  const [sent, setSent] = useState<"sent" | "again" | null>(null);
  const nv = nextVisit(h);
  const headingId = `dental-clinic-${h.linkId}`;
  return (
    <section className="kx-card space-y-4 p-5" aria-labelledby={headingId} data-testid="dental-clinic">
      <header className="flex items-center gap-3"><IconTile><ToothIcon /></IconTile><h2 id={headingId} className="min-w-0 flex-1 text-xl"><bdi>{h.clinic.name}</bdi></h2></header>
      {h.unavailable && <StatusBanner tone="warning" icon={<TriangleAlert />} data-testid="dental-clinic-down"><p>{t("dentalCare.clinicDown")}</p></StatusBanner>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-muted/60 p-4"><p className="text-sm text-muted-foreground">{t("dentalCare.nextVisit")}</p>
          {nv ? <p className="mt-1 flex items-center gap-1.5 font-semibold" data-testid="dental-next-visit"><CalendarClock className="h-4 w-4 text-ocean" aria-hidden="true" />{formatDayLong(nv.start, lang)} · <span className="kx-label-num" dir="ltr">{formatTime(nv.start, lang)}</span></p> : <p className="mt-1 font-medium">{t("dentalCare.noVisit")}</p>}
        </div>
        {h.recalls.length > 0 && <ul className="space-y-1 rounded-xl bg-muted/60 p-4 text-sm">{h.recalls.map((r) => <li key={r.id} data-testid="dental-recall"><span className="font-medium">{t(`dentalCare.recall.${r.kind}`, { defaultValue: r.kind })}</span> · <span className="text-muted-foreground">{t("dentalCare.dueOn", { date: formatDate(r.dueOn, lang) })}</span></li>)}</ul>}
      </div>
      {sortPlans(h.plans).map((p) => <PlanCard key={p.id} p={p} />)}
      {sent && <StatusBanner tone="success" icon={<CalendarPlus />} data-testid="dental-request-result"><p>{t(sent === "again" ? "dentalCare.requestAgain" : "dentalCare.requestSent")}</p></StatusBanner>}
      {req.isError && <StatusBanner tone="danger" icon={<TriangleAlert />} data-testid="dental-request-error"><p>{t("dentalCare.requestFailed")}</p></StatusBanner>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!!h.unavailable || req.isPending} onClick={() => req.mutate(h.linkId, { onSuccess: (r) => setSent(r.duplicate ? "again" : "sent") })} data-testid="dental-request"><CalendarPlus aria-hidden="true" />{t("dentalCare.request")}</Button>
        <Button variant="outline" onClick={() => onUnlink(h)} data-testid="dental-unlink">{t("dentalCare.unlink")}<span className="sr-only">: {h.clinic.name}</span></Button>
      </div>
    </section>
  );
}

/** `/dental`: "My dental care", as in the app. Link a clinic with its one-time code, read the plan live, ask for a visit (the clinic books it). */
export default function DentalCarePage() {
  const { t } = useTranslation();
  const q = useDentalHome();
  const link = useLinkDental();
  const unlink = useUnlinkDental();
  const [open, setOpen] = useState(false);
  const [orgRef, setOrgRef] = useState("");
  const [code, setCode] = useState("");
  const [target, setTarget] = useState<DentalClinicHome | null>(null);
  const items = q.data?.items ?? [];
  const err = link.error instanceof ApiError ? link.error : link.error ? new ApiError(0, "GENERIC", "") : null;
  const save = () => link.mutate({ orgRef, code }, { onSuccess: () => { setOpen(false); setOrgRef(""); setCode(""); } });
  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="dental-care">
      <PageHeader title={t("dentalCare.title")} hint={t("dentalCare.hint")} icon={<ToothIcon />} />
      <StatusBanner tone="neutral" icon={<ShieldCheck />} data-testid="dental-privacy"><p>{t("dentalCare.privacy")}</p></StatusBanner>
      {q.isLoading ? <CardSkeleton rows={2} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          {items.length === 0
            ? <div className="kx-card flex flex-col items-center gap-2 px-6 py-10 text-center" data-testid="dental-none"><Link2 className="h-10 w-10 text-ocean" aria-hidden="true" /><h2 className="text-lg">{t("dentalCare.none")}</h2><p className="max-w-md text-sm text-muted-foreground">{t("dentalCare.noneHint")}</p></div>
            : items.map((h) => <ClinicCard key={h.linkId} h={h} onUnlink={setTarget} />)}
          <Button size="lg" variant={items.length ? "outline" : "default"} onClick={() => { link.reset(); setOpen(true); }} data-testid="dental-link-open"><Plus aria-hidden="true" />{t("dentalCare.link")}</Button>
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="dental-link-dialog">
          <DialogHeader><DialogTitle>{t("dentalCare.link")}</DialogTitle><DialogDescription>{t("dentalCare.linkHelp")}</DialogDescription></DialogHeader>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (linkFormValid(orgRef, code) && !link.isPending) save(); }}>
            <FormField label={t("dentalCare.clinicId")} required><Input value={orgRef} onChange={(e) => setOrgRef(e.target.value)} autoComplete="off" spellCheck={false} dir="ltr" data-testid="dental-orgref" /></FormField>
            <FormField label={t("dentalCare.code")} required><Input value={code} onChange={(e) => setCode(cleanCode(e.target.value))} autoComplete="one-time-code" spellCheck={false} dir="ltr" className="kx-label-num tracking-widest" data-testid="dental-code" /></FormField>
            {err && <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="dental-link-error"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{t(`dentalCare.linkError.${linkErrorKey(err.code)}`)}</p>}
            <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>{t("appointment.keep")}</Button><Button type="submit" disabled={!linkFormValid(orgRef, code) || link.isPending} data-testid="dental-link-save">{t("dentalCare.linkSave")}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent data-testid="dental-unlink-dialog">
          <DialogHeader><DialogTitle>{t("dentalCare.unlinkTitle")}</DialogTitle><DialogDescription>{t("dentalCare.unlinkBody", { clinic: target?.clinic.name ?? "" })}</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setTarget(null)}>{t("appointment.keep")}</Button><Button variant="destructive" disabled={unlink.isPending} onClick={() => target && unlink.mutate(target.linkId, { onSuccess: () => setTarget(null) })} data-testid="dental-unlink-confirm">{t("dentalCare.unlink")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
