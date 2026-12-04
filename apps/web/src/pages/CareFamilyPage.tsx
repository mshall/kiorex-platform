import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { CalendarClock, ChevronLeft, FileText, HeartHandshake, Receipt, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardSkeleton } from "@/components/states";
import { FormField, PageHeader, StatusBanner, StatusChip } from "@/components/kit";
import { CareError, Section } from "@/components/care/CareBits";
import { cleanPhone, E164, loc, useAcceptFamily, useEndFamily, useFamilyGrants, useFamilyView, useInviteFamily } from "@/api/care";
import { formatDate, formatDayLong, formatMinor, formatTime } from "@/lib/format";

const DAYS = [30, 90, 180, 365];

function FamilyViewPanel({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const v = useFamilyView(id);
  if (v.isLoading) return <CardSkeleton rows={2} />;
  if (v.error || !v.data) return <CareError error={v.error} />;
  const name = loc(lang, v.data.owner.name ?? "", v.data.owner.nameAr);
  return (
    <section className="kx-card space-y-4 p-5" aria-labelledby="care-fv-h" data-testid="care-family-view">
      <h2 id="care-fv-h" className="text-lg">{t("care.family.viewTitle", { name })}</h2>
      {v.data.items.length === 0 && <p className="text-sm text-muted-foreground">{t("care.family.nothing")}</p>}
      {v.data.items.map((p) => p.unavailable ? <p key={p.providerId} className="text-sm text-muted-foreground" data-testid="care-provider-unavailable">{t("care.unavailable", { provider: p.providerName })}</p> : (
        <div key={p.providerId} className="space-y-4">
          <p className="text-sm font-medium text-muted-foreground"><bdi>{p.providerName}</bdi></p>
          <div className="space-y-1"><h3 className="flex items-center gap-2 font-semibold"><CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />{t("care.family.schedule")}</h3>
            {(p.schedule ?? []).length ? <ul className="text-sm">{p.schedule!.map((s) => <li key={s.ref} data-testid="care-fv-visit">{formatDayLong(s.startsAt, lang)} · <span className="kx-label-num" dir="ltr">{formatTime(s.startsAt, lang)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">{t("care.family.nothing")}</p>}</div>
          {p.carePlan && <div className="space-y-1"><h3 className="flex items-center gap-2 font-semibold"><HeartHandshake className="h-4 w-4 text-primary" aria-hidden="true" />{t("care.family.carePlan")}</h3>
            <p className="text-sm font-medium"><bdi>{loc(lang, p.carePlan.title, p.carePlan.titleAr)}</bdi></p>
            <ul className="list-disc ps-5 text-sm">{(lang.startsWith("ar") && p.carePlan.goalsAr?.length ? p.carePlan.goalsAr : p.carePlan.goals).map((g) => <li key={g}><bdi>{g}</bdi></li>)}</ul></div>}
          <div className="space-y-1"><h3 className="flex items-center gap-2 font-semibold"><FileText className="h-4 w-4 text-primary" aria-hidden="true" />{t("care.family.summaries")}</h3>
            {(p.visitSummaries ?? []).length ? <ul className="space-y-1 text-sm">{p.visitSummaries!.map((s) => <li key={s.ref}><span className="text-muted-foreground">{formatDate(s.at, lang)}:</span> <bdi>{loc(lang, s.summary, s.summaryAr)}</bdi></li>)}</ul> : <p className="text-sm text-muted-foreground">{t("care.family.nothing")}</p>}</div>
          <div className="space-y-1"><h3 className="flex items-center gap-2 font-semibold"><Receipt className="h-4 w-4 text-primary" aria-hidden="true" />{t("care.family.invoices")}</h3>
            {(p.invoices ?? []).length ? <ul className="text-sm">{p.invoices!.map((i) => <li key={i.invoiceRef} className="kx-label-num" data-testid="care-fv-invoice">{t("care.family.balance", { amount: formatMinor(i.balanceMinor, lang, i.currency) })}</li>)}</ul> : <p className="text-sm text-muted-foreground">{t("care.family.nothing")}</p>}</div>
        </div>
      ))}
    </section>
  );
}

/** `/care/family`: N04. Invite a family member (view only, chosen duration, revocable), accept invitations, and follow a family member's home care. */
export default function CareFamilyPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const grants = useFamilyGrants();
  const invite = useInviteFamily();
  const accept = useAcceptFamily();
  const end = useEndFamily();
  const [phone, setPhone] = useState("");
  const [days, setDays] = useState(90);
  const [viewing, setViewing] = useState<string | null>(null);
  const valid = E164.test(cleanPhone(phone));
  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="care-family">
      <Button asChild variant="ghost" size="sm"><Link to="/care"><ChevronLeft className="rtl-flip" aria-hidden="true" />{t("care.forms.back")}</Link></Button>
      <PageHeader title={t("care.family.title")} hint={t("care.family.hint")} icon={<Users />} />
      <Section id="care-family-invite" title={t("care.family.invite")} icon={<ShieldCheck />}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid && !invite.isPending) invite.mutate({ phone, days }, { onSuccess: () => setPhone("") }); }}>
          <FormField label={t("care.family.phone")} hint={t("care.family.phoneHint")} required><Input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="+20…" data-testid="care-family-phone" /></FormField>
          <fieldset className="space-y-2"><legend className="text-sm font-medium">{t("care.family.days")}</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup">{DAYS.map((n) => <button key={n} type="button" role="radio" aria-checked={days === n} data-active={days === n} className="kx-chip min-h-11 px-4" onClick={() => setDays(n)}>{t("care.family.daysOption", { n })}</button>)}</div></fieldset>
          <p className="text-xs text-muted-foreground">{t("care.family.consent")}</p>
          {invite.isSuccess && <StatusBanner tone="success" data-testid="care-family-invited"><p>{t("care.family.invited", { phone: invite.data.memberPhoneMasked })}</p></StatusBanner>}
          <CareError error={invite.error} />
          <Button type="submit" disabled={!valid || invite.isPending} data-testid="care-family-send">{t("care.family.send")}</Button>
        </form>
      </Section>
      {grants.isLoading ? <CardSkeleton rows={2} /> : grants.error ? <CareError error={grants.error} /> : (
        <>
          <Section id="care-family-given" title={t("care.family.given")} icon={<Users />}>
            {!grants.data?.given.length ? <p className="text-sm text-muted-foreground">{t("care.family.noneGiven")}</p> : (
              <ul className="divide-y">{grants.data.given.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-3 py-3" data-testid="care-family-given-row">
                  <span className="kx-label-num min-w-0 flex-1" dir="ltr">{g.memberPhoneMasked}</span>
                  <StatusChip tone={g.status === "ACTIVE" ? "success" : "warning"}>{t(g.status === "ACTIVE" ? "care.family.active" : "care.family.pending")}</StatusChip>
                  <span className="text-xs text-muted-foreground">{t("care.family.until", { date: formatDate(g.expiresAt, lang) })}</span>
                  <Button size="sm" variant="outline" disabled={end.isPending} onClick={() => end.mutate(g.id)} data-testid="care-family-revoke">{t("care.family.revoke")}</Button>
                </li>))}</ul>
            )}
          </Section>
          <Section id="care-family-received" title={t("care.family.received")} icon={<HeartHandshake />}>
            {!grants.data?.received.length ? <p className="text-sm text-muted-foreground">{t("care.family.noneReceived")}</p> : (
              <ul className="divide-y">{grants.data.received.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-3 py-3" data-testid="care-family-received-row">
                  <span className="min-w-0 flex-1 font-medium"><bdi>{loc(lang, g.ownerName ?? "", g.ownerNameAr)}</bdi></span>
                  <StatusChip tone={g.status === "ACTIVE" ? "success" : "warning"}>{t(g.status === "ACTIVE" ? "care.family.active" : "care.family.pending")}</StatusChip>
                  {g.status === "PENDING" ? <Button size="sm" disabled={accept.isPending} onClick={() => accept.mutate(g.id)} data-testid="care-family-accept">{t("care.family.accept")}</Button>
                    : <Button size="sm" onClick={() => setViewing(g.id)} data-testid="care-family-view-open">{t("care.family.view")}</Button>}
                  <Button size="sm" variant="outline" disabled={end.isPending} onClick={() => { end.mutate(g.id); if (viewing === g.id) setViewing(null); }} data-testid="care-family-leave">{t("care.family.leave")}</Button>
                </li>))}</ul>
            )}
          </Section>
          {viewing && <FamilyViewPanel id={viewing} />}
        </>
      )}
    </div>
  );
}
