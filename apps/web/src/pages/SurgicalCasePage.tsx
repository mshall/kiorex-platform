import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ClipboardList, ShieldAlert } from "lucide-react";
import { FeatureGate } from "@/hooks/useFeature";
import { PageHeader, StatusBanner } from "@/components/kit";
import { CardSkeleton } from "@/components/states";
import { useSurgicalCaseWorkspace } from "@/api/surgicalCare";

const FLAG = "kiorex.surgical_care";

function CaseBody() {
  const { t } = useTranslation();
  const { id } = useParams();
  const ws = useSurgicalCaseWorkspace(id);

  if (ws.isLoading) return <CardSkeleton rows={3} />;
  if (ws.error || !ws.data) {
    return <p className="text-sm text-muted-foreground" data-testid="surgical-case-error">{t("surgical.caseMissing")}</p>;
  }

  const c = ws.data.case as {
    id: string;
    journeyStatus: string;
    medicalReadiness: string;
    clinicalConsentRecorded: boolean;
    coordinatorRef?: string | null;
    operatingModel: string;
    procedureId?: string | null;
  };
  const quotes = (ws.data.quotations as Array<{ quotationId: string; status: string; patientPayableMinor: number; currency: string }>) ?? [];
  const travel = (ws.data.travel as Array<{ id: string; kind: string; status: string }>) ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="surgical-case">
      <PageHeader title={t("surgical.caseTitle")} hint={t("surgical.caseHint")} icon={<ClipboardList />} />
      <StatusBanner tone="warning" icon={<ShieldAlert />}>
        <p>{String(ws.data.emergencyNote ?? t("surgical.emergency"))}</p>
      </StatusBanner>

      <dl className="kx-card grid gap-3 p-4 sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">{t("surgical.status")}</dt><dd className="font-medium" data-testid="surgical-case-status">{c.journeyStatus}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{t("surgical.readiness")}</dt><dd className="font-medium">{c.medicalReadiness}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{t("surgical.consent")}</dt><dd className="font-medium">{c.clinicalConsentRecorded ? t("surgical.yes") : t("surgical.no")}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{t("surgical.coordinator")}</dt><dd className="font-medium">{c.coordinatorRef || t("surgical.unassigned")}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{t("surgical.model")}</dt><dd className="font-medium">{c.operatingModel}</dd></div>
        <div><dt className="text-xs text-muted-foreground">{t("surgical.procedure")}</dt><dd className="font-medium">{c.procedureId || "—"}</dd></div>
      </dl>

      <section aria-labelledby="surgical-quotes-h">
        <h2 id="surgical-quotes-h" className="mb-2 text-lg font-semibold">{t("surgical.quotations")}</h2>
        {quotes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("surgical.noQuotes")}</p>
        ) : (
          <ul className="space-y-2">
            {quotes.map((q) => (
              <li key={q.quotationId} className="kx-card p-3 text-sm">
                <span className="font-medium">{q.quotationId}</span> · {q.status} · {(q.patientPayableMinor / 100).toFixed(2)} {q.currency}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="surgical-travel-h">
        <h2 id="surgical-travel-h" className="mb-2 text-lg font-semibold">{t("surgical.travel")}</h2>
        {travel.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("surgical.noTravel")}</p>
        ) : (
          <ul className="space-y-2">
            {travel.map((r) => (
              <li key={r.id} className="kx-card p-3 text-sm">{r.kind} · {r.status}</li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-muted-foreground">{t("surgical.quoteNotConsent")}</p>
    </div>
  );
}

export default function SurgicalCasePage() {
  return (
    <FeatureGate flag={FLAG}>
      <CaseBody />
    </FeatureGate>
  );
}
