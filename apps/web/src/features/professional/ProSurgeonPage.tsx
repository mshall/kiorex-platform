import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Stethoscope } from "lucide-react";
import { useSurgeon } from "@/api/professional";
import { PageHeader, StatusChip } from "@/components/kit";
import { formatDate, formatDateTime } from "@/lib/format";
import { Gate, Loaded, Nothing, ProNav, Section, Totals, useNamed } from "./shared";

const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function Body() {
  const { t, i18n } = useTranslation();
  const named = useNamed();
  const q = useSurgeon();
  return (
    <Loaded q={q}>
      {(s) => (
        <div className="space-y-4">
          <Section title={named(s.profile.nameEn, s.profile.nameAr)} testId="pro-surgeon-profile">
            <p className="flex flex-wrap items-center gap-2 text-sm"><StatusChip tone={s.profile.status === "VERIFIED" ? "success" : "warning"}>{t(`pro.status.${s.profile.status}`, s.profile.status)}</StatusChip><span className="text-muted-foreground">{[s.profile.specialty, s.profile.licenceValidTo ? t("pro.licenceUntil", { date: formatDate(s.profile.licenceValidTo, i18n.language) }) : null].filter(Boolean).join(" · ")}</span></p>
            <p className="text-sm"><Link className="text-primary underline" to="/pro/profile">{t("pro.nav.profile")}</Link></p>
          </Section>
          <Section title={t("pro.surgeon.tasks")} testId="pro-surgeon-tasks">
            {s.cases.every((c) => !c.next) && s.expiring.length === 0 ? <Nothing /> : (
              <ul className="space-y-1.5 text-sm">
                {s.cases.filter((c) => c.next).map((c) => <li key={c.id}><Link className="text-primary underline" to={`/surgical-care/cases/${c.id}`}>{t(`pro.surgeon.next.${c.next}`)} · {c.patientDisplayRef ?? named(c.procedureNameEn ?? c.procedureId, c.procedureNameAr)}</Link></li>)}
                {s.expiring.map((x) => <li key={x.id}>{[t(`pro.tasks.${x.kind}`, x.kind), x.orgNameEn || x.orgNameAr ? named(x.orgNameEn, x.orgNameAr) : null, formatDate(x.dueAt, i18n.language)].filter(Boolean).join(" · ")}</li>)}
              </ul>
            )}
          </Section>
          <Section title={t("pro.surgeon.cases")} testId="pro-cases">
            {s.cases.length === 0 ? <Nothing /> : (
              <ul className="divide-y divide-border text-sm">
                {s.cases.map((c) => (
                  <li key={c.id} className="py-2">
                    <Link className="font-medium text-primary underline" to={`/surgical-care/cases/${c.id}`}>{named(c.procedureNameEn ?? c.procedureId, c.procedureNameAr)}</Link>
                    <span className="block text-muted-foreground">{[c.patientDisplayRef, named(c.facilityNameEn, c.facilityNameAr), t(`pro.surgeon.readiness.${c.medicalReadiness}`, c.medicalReadiness)].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title={t("pro.surgeon.schedule")}>
            {s.surgeries.length === 0 ? <Nothing /> : <ul className="space-y-1.5 text-sm">{s.surgeries.map((e) => <li key={e.id}>{formatDateTime(e.startsAt, i18n.language)}</li>)}</ul>}
          </Section>
          <Section title={t("pro.surgeon.quotations")} testId="pro-quotations">
            {s.quotations.length === 0 ? <Nothing /> : <ul className="space-y-1.5 text-sm">{s.quotations.map((x) => <li key={x.quotationId} className="flex flex-wrap justify-between gap-2"><Link className="text-primary underline" to={`/surgical-care/cases/${x.caseId}`}>{x.quotationId}</Link><span className="text-muted-foreground">{[t(`pro.surgeon.quote.${x.status}`, x.status), x.validUntil ? formatDate(x.validUntil, i18n.language) : null, x.approvedByMe ? t("pro.surgeon.approvedByMe") : null].filter(Boolean).join(" · ")}</span></li>)}</ul>}
          </Section>
          <Section title={t("pro.finance.mine")} testId="pro-surgeon-earnings">
            <Totals totals={s.earnings} />
            <p className="text-sm"><Link className="text-primary underline" to="/pro/finance">{t("pro.nav.finance")}</Link></p>
          </Section>
          <Section title={t("pro.surgeon.disputes")} testId="pro-disputes">
            {s.disputes.length === 0 ? <Nothing /> : <ul className="space-y-1.5 text-sm">{s.disputes.map((x) => <li key={x.id} className="flex flex-wrap justify-between gap-2"><Link className="text-primary underline" to={`/surgical-care/cases/${x.caseId}`}>{t(`pro.surgeon.dispute.${x.kind}`, x.kind)}</Link><span className="text-muted-foreground">{t(`pro.surgeon.disputeState.${x.state}`, x.state)} · {formatDate(x.reviewDueAt, i18n.language)}</span></li>)}</ul>}
          </Section>
          <Section title={t("pro.surgeon.sites")} testId="pro-sites">
            {s.sites.length === 0 ? <Nothing /> : s.sites.map((a) => (
              <div key={a.id} className="space-y-1 text-sm">
                <p className="font-medium">{named(a.facilityNameEn, a.facilityNameAr)}</p>
                {!!a.hours?.length && <p className="text-muted-foreground">{t("pro.surgeon.open")}: {a.hours.map((h) => `${new Intl.DateTimeFormat(i18n.language, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2027, 0, 3 + h.weekday)))} ${clock(h.startMinute)}–${clock(h.endMinute)}`).join("، ")}</p>}
                <ul className="space-y-1">
                  {a.privileges.map((v) => <li key={v.id} className="flex flex-wrap items-center justify-between gap-2"><span>{named(v.nameEn ?? v.procedureId, v.nameAr)}</span><StatusChip tone={v.usable ? "success" : "warning"}>{v.usable ? t("pro.surgeon.usable") : t("pro.surgeon.notUsable")}</StatusChip></li>)}
                  {a.privileges.length === 0 && <li className="text-muted-foreground">{t("pro.surgeon.noPrivileges")}</li>}
                </ul>
              </div>
            ))}
          </Section>
        </div>
      )}
    </Loaded>
  );
}

export default function ProSurgeonPage() {
  const { t } = useTranslation();
  return (
    <Gate>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.nav.surgeon")} hint={t("pro.surgeon.hint")} icon={<Stethoscope />} />
        <ProNav />
        <Body />
      </div>
    </Gate>
  );
}
