import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FeatureGate } from "@/hooks/useFeature";
import { Button } from "@/components/ui/button";
import { money, raPath, useRaGet, useRaPost, type RaJourney } from "@/api/revenueAssurance";

function Body({ caseId }: { caseId: string }) {
  const { t } = useTranslation();
  const journey = useRaGet<RaJourney>(raPath.my(caseId, "journey"));
  const confirm = useRaPost<{ category: string; provided: boolean; needsAssistance?: boolean }>(() => raPath.my(caseId, "confirmation"));
  if (!journey.data) return null;
  const j = journey.data;
  const answer = (provided: boolean) => confirm.mutate({ category: "PROCEDURE_COMPLETED", provided, needsAssistance: !provided });
  return (
    <section className="kx-card space-y-3 p-4 text-sm" data-testid="surgical-value">
      <h2 className="text-lg font-semibold">{t("ra.journey.title")}</h2>
      {j.package ? (
        <div>
          <h3 className="font-medium">{t("ra.journey.package")} · <bdi>{money(j.package.patientPayableMinor, j.package.currency)}</bdi></h3>
          <ul>
            {j.package.lines.map((l, i) => (
              <li key={`${l.item}-${i}`}><bdi>{l.item}</bdi> × {l.quantity} · {t(`ra.inclusion.${l.inclusion}`, { defaultValue: l.inclusion })}</li>
            ))}
          </ul>
        </div>
      ) : <p className="text-muted-foreground">{t("ra.journey.noPackage")}</p>}
      <div>
        <h3 className="font-medium">{t("ra.journey.services")}</h3>
        <p className="text-xs text-muted-foreground">{t("ra.journey.choice")}</p>
        <ul className="mt-1 flex flex-wrap gap-2">
          {j.services.map((s) => (
            <li key={s}><Link className="underline" to={`/${s}`}>{t(`ra.service.${s.replace("/", "_")}`, { defaultValue: s })}</Link></li>
          ))}
        </ul>
      </div>
      <div className="space-y-2">
        <p>{t("ra.journey.confirmQuestion")}</p>
        {j.confirmationRecorded || confirm.isSuccess ? (
          <p role="status">{t("ra.journey.confirmed")}</p>
        ) : (
          <>
            <Button size="sm" disabled={confirm.isPending} onClick={() => answer(true)}>{t("ra.journey.yes")}</Button>
            <Button size="sm" variant="outline" className="ms-2" disabled={confirm.isPending} onClick={() => answer(false)}>{t("ra.journey.notYet")}</Button>
          </>
        )}
        {confirm.error ? <p role="alert" className="font-medium text-destructive">{t("ra.failed")}</p> : null}
        <p className="text-xs text-muted-foreground">{t("ra.journey.optional")}</p>
      </div>
    </section>
  );
}

export function CaseValuePanel({ caseId }: { caseId: string }) {
  return (
    <FeatureGate flag="kiorex.revenue_assurance" fallback={null}>
      <Body caseId={caseId} />
    </FeatureGate>
  );
}
