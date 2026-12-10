import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BriefcaseMedical } from "lucide-react";
import { useProHome } from "@/api/professional";
import { PageHeader, StatusChip } from "@/components/kit";
import { formatDate, formatDateTime } from "@/lib/format";
import { Gate, Loaded, Nothing, ProNav, Section, Totals, useNamed } from "./shared";

const TONE = { URGENT: "danger", WARNING: "warning", INFO: "info" } as const;

function Body() {
  const { t, i18n } = useTranslation();
  const named = useNamed();
  const q = useProHome();
  return (
    <Loaded q={q}>
      {(h) => (
        <div className="space-y-4">
          <Section title={named(h.profile.nameEn, h.profile.nameAr)} testId="pro-identity">
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <StatusChip tone={h.profile.status === "VERIFIED" ? "success" : "warning"}>{t(`pro.status.${h.profile.status}`, h.profile.status)}</StatusChip>
              <span>{h.profile.specialty}</span>
              {h.profile.licenceValidTo && <span>{t("pro.licenceUntil", { date: formatDate(h.profile.licenceValidTo, i18n.language) })}</span>}
            </p>
          </Section>
          <Section title={t("pro.tasks.title")} testId="pro-tasks">
            {h.tasks.length === 0 ? <Nothing /> : (
              <ul className="divide-y divide-border">
                {h.tasks.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0">
                      {x.link ? <Link className="font-medium text-primary underline" to={x.link}>{t(`pro.tasks.${x.kind}`, x.kind)}</Link> : <span className="font-medium">{t(`pro.tasks.${x.kind}`, x.kind)}</span>}
                      <span className="block text-muted-foreground">{[x.orgNameEn || x.orgNameAr ? named(x.orgNameEn, x.orgNameAr) : null, x.dueAt ? formatDate(x.dueAt, i18n.language) : null].filter(Boolean).join(" · ")}</span>
                    </span>
                    <StatusChip tone={TONE[x.severity]}>{t(`pro.severity.${x.severity}`)}</StatusChip>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title={t("pro.upcoming")} testId="pro-upcoming">
            {h.upcoming.length === 0 ? <Nothing /> : (
              <ul className="space-y-2 text-sm">
                {h.upcoming.map((e) => <li key={e.id} className="flex justify-between gap-3"><span>{formatDateTime(e.startsAt, i18n.language)}</span><span className="text-muted-foreground">{e.privateTitle || t(`pro.category.${e.category}`, e.category)}</span></li>)}
              </ul>
            )}
          </Section>
          <Section title={t("pro.affiliations")} testId="pro-affiliations">
            {h.affiliations.length === 0 ? <Nothing /> : (
              <ul className="space-y-2 text-sm">
                {h.affiliations.map((a) => <li key={a.id} className="flex flex-wrap justify-between gap-2"><span className="font-medium">{named(a.facilityNameEn, a.facilityNameAr)}</span><StatusChip tone={a.status === "ACTIVE" ? "success" : "neutral"}>{t(`pro.status.${a.status}`, a.status)}</StatusChip></li>)}
              </ul>
            )}
          </Section>
          <Section title={t("pro.finance.mine")}><Totals totals={h.finance.totals} /></Section>
          {h.organizations.length > 0 && (
            <Section title={t("pro.organizations")} testId="pro-organizations">
              <ul className="flex flex-wrap gap-2 text-sm">
                {h.organizations.map((o) => <li key={o.orgRef}><Link className="rounded-full border border-input bg-card px-3 py-1.5 font-medium" to={`/pro/organizations/${encodeURIComponent(o.orgRef)}`}>{named(o.nameEn ?? o.orgRef, o.nameAr)}</Link></li>)}
              </ul>
            </Section>
          )}
        </div>
      )}
    </Loaded>
  );
}

export default function ProHomePage() {
  const { t } = useTranslation();
  return (
    <Gate>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.title")} hint={t("pro.hint")} icon={<BriefcaseMedical />} />
        <ProNav />
        <Body />
      </div>
    </Gate>
  );
}
