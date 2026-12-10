import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Stethoscope } from "lucide-react";
import { useSurgeon } from "@/api/professional";
import { PageHeader, StatusChip } from "@/components/kit";
import { formatDateTime } from "@/lib/format";
import { Gate, Loaded, Nothing, ProNav, Section, useNamed } from "./shared";

function Body() {
  const { t, i18n } = useTranslation();
  const named = useNamed();
  const q = useSurgeon();
  return (
    <Loaded q={q}>
      {(s) => (
        <div className="space-y-4">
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
          <Section title={t("pro.surgeon.sites")} testId="pro-sites">
            {s.sites.length === 0 ? <Nothing /> : s.sites.map((a) => (
              <div key={a.id} className="space-y-1 text-sm">
                <p className="font-medium">{named(a.facilityNameEn, a.facilityNameAr)}</p>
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
