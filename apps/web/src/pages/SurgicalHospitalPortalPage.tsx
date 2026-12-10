import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Building2 } from "lucide-react";
import { FeatureGate } from "@/hooks/useFeature";
import { PageHeader } from "@/components/kit";
import { CardSkeleton } from "@/components/states";
import { useHospitalPartnerCases } from "@/api/surgicalCare";
import { FacilityPanel } from "./medical-travel/FacilityPanel";

const FLAG = "kiorex.surgical_care";

function HospitalBody() {
  const { t } = useTranslation();
  const [facilityRef, setFacilityRef] = useState("facility_demo_eg");
  const q = useHospitalPartnerCases(facilityRef);
  const cases = useMemo(() => (q.data?.cases as Array<Record<string, unknown>>) ?? [], [q.data]);

  return (
    <div className="mx-auto max-w-4xl space-y-6" data-testid="surgical-hospital-portal">
      <PageHeader title={t("surgical.hospitalPortalTitle")} hint={t("surgical.hospitalPortalHint")} icon={<Building2 />} />
      <label className="block space-y-1 text-sm">
        <span className="text-muted-foreground">{t("surgical.facilityRef")}</span>
        <input
          className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm"
          value={facilityRef}
          onChange={(e) => setFacilityRef(e.target.value)}
          data-testid="surgical-hospital-facility"
        />
      </label>
      <p className="text-sm text-muted-foreground">{String(q.data?.note ?? "")}</p>
      {q.isLoading ? (
        <CardSkeleton rows={3} />
      ) : cases.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("surgical.hospitalEmpty")}</p>
      ) : (
        <ul className="space-y-2">
          {cases.map((c) => (
            <li key={String(c.id)} className="kx-card p-3 text-sm" data-testid="surgical-hospital-case">
              <div className="font-medium">{String(c.id)}</div>
              <div className="text-muted-foreground">
                {String(c.journeyStatus)} · {String(c.procedureId ?? "—")} · readiness {String(c.medicalReadiness)}
              </div>
              <div className="text-xs text-muted-foreground">
                interpreter {String(c.interpreterStatus ?? "NONE")}
                {c.clinicOperationExternalRef ? ` · op ${String(c.clinicOperationExternalRef)}` : ""}
              </div>
            </li>
          ))}
        </ul>
      )}
      <FacilityPanel facilityId={facilityRef} />
    </div>
  );
}

export default function SurgicalHospitalPortalPage() {
  return (
    <FeatureGate flag={FLAG}>
      <HospitalBody />
    </FeatureGate>
  );
}
