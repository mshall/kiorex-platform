import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Building2 } from "lucide-react";
import { useOrgFinance, useOrgHome } from "@/api/professional";
import { PageHeader, StatusChip } from "@/components/kit";
import { formatDate, formatDateTime } from "@/lib/format";
import { Ledger } from "./ProFinancePage";
import { ProviderReviews } from "./ProviderReviews";
import { SchedulingRules } from "./SchedulingRules";
import { Gate, Loaded, Nothing, Section, useNamed } from "./shared";

function Body({ orgRef }: { orgRef: string }) {
  const { t, i18n } = useTranslation();
  const named = useNamed();
  const q = useOrgHome(orgRef);
  const money = useOrgFinance(orgRef);
  return (
    <Loaded q={q}>
      {(o) => {
        const who = (id: string | null) => { const p = o.practitioners.find((x) => x.practitionerId === id); return p ? named(p.nameEn, p.nameAr) : ""; };
        return (
          <div className="space-y-4">
            <Section title={named(o.facility?.nameEn, o.facility?.nameAr)} testId="pro-org">
              {o.branches.length > 0 && <p className="text-sm text-muted-foreground">{t("pro.org.branches")}: {o.branches.map((b) => named(b.nameEn, b.nameAr)).join("، ")}</p>}
            </Section>
            <Section title={t("pro.org.exceptions")} testId="pro-org-exceptions">
              {o.exceptions.length === 0 ? <Nothing /> : <ul className="space-y-1.5 text-sm">{o.exceptions.map((x, i) => <li key={`${x.kind}-${i}`}>{[t(`pro.tasks.${x.kind}`, x.kind), who(x.practitionerId), x.at ? formatDate(x.at, i18n.language) : null].filter(Boolean).join(" · ")}</li>)}</ul>}
            </Section>
            <Section title={t("pro.org.people")}>
              {o.practitioners.length === 0 ? <Nothing /> : <ul className="divide-y divide-border text-sm">{o.practitioners.map((p) => <li key={p.affiliationId} className="flex flex-wrap justify-between gap-2 py-2"><span>{named(p.nameEn, p.nameAr)} <span className="text-muted-foreground">{p.specialty}</span></span><StatusChip tone={p.status === "ACTIVE" ? "success" : "warning"}>{t(`pro.status.${p.status}`, p.status)}</StatusChip></li>)}</ul>}
            </Section>
            <Section title={t("pro.upcoming")}>
              {o.upcoming.length === 0 ? <Nothing /> : <ul className="space-y-1.5 text-sm">{o.upcoming.map((e, i) => <li key={i} className="flex justify-between gap-3"><span>{formatDateTime(e.startsAt, i18n.language)} · {who(e.practitionerId)}</span><span className="text-muted-foreground">{t(`pro.category.${e.category}`, e.category)}</span></li>)}</ul>}
            </Section>
            <SchedulingRules orgRef={orgRef} />
            <ProviderReviews type="HOSPITAL" id={orgRef} />
            {money.data && <Section title={t("pro.finance.org")} testId="pro-org-finance"><Ledger data={money.data} /></Section>}
          </div>
        );
      }}
    </Loaded>
  );
}

export default function ProOrganizationPage() {
  const { t } = useTranslation();
  const { ref = "" } = useParams();
  return (
    <Gate>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.org.title")} hint={t("pro.org.hint")} icon={<Building2 />} />
        <Body orgRef={ref} />
      </div>
    </Gate>
  );
}
