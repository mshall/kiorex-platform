import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Hospital, ShieldAlert } from "lucide-react";
import { FeatureGate } from "@/hooks/useFeature";
import { PageHeader, StatusBanner } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { CardSkeleton } from "@/components/states";
import { useCreateSurgicalInquiry, useSurgicalProcedures } from "@/api/surgicalCare";
import { useMarket } from "@/components/MarketSelector";

const FLAG = "kiorex.surgical_care";

/**
 * Assessment-first Surgical Care marketplace section.
 * No countdown timers, artificial scarcity, or impulse-purchase UX.
 * Flag OFF → awaiting / unavailable (FeatureGate).
 */
function SurgicalCareBody() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  const market = useMarket() || "EG";
  const procs = useSurgicalProcedures(market);
  const create = useCreateSurgicalInquiry();
  const [selected, setSelected] = useState<string>("");
  const [createdId, setCreatedId] = useState<string | null>(null);

  const list = useMemo(() => procs.data ?? [], [procs.data]);

  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="surgical-care">
      <PageHeader title={t("surgical.title")} hint={t("surgical.hint")} icon={<Hospital />} />
      <StatusBanner tone="warning" icon={<ShieldAlert />} data-testid="surgical-trust">
        <p>{t("surgical.trust")}</p>
        <p className="mt-1 text-sm">{t("surgical.emergency")}</p>
      </StatusBanner>

      <section className="space-y-3" aria-labelledby="surgical-proc-h">
        <h2 id="surgical-proc-h" className="text-lg font-semibold">{t("surgical.procedures")}</h2>
        {procs.isLoading ? (
          <CardSkeleton rows={2} />
        ) : list.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="surgical-empty">{t("surgical.empty")}</p>
        ) : (
          <ul className="space-y-3">
            {list.map((p) => {
              const name = ar ? p.nameAr : p.nameEn;
              const desc = ar ? p.descriptionAr : p.descriptionEn;
              return (
                <li key={p.id}>
                  <label className="kx-card flex cursor-pointer gap-3 p-4">
                    <input
                      type="radio"
                      name="procedure"
                      className="mt-1"
                      checked={selected === p.procedureId}
                      onChange={() => setSelected(p.procedureId)}
                      data-testid={`surgical-proc-${p.procedureId}`}
                    />
                    <span>
                      <span className="block font-medium">{name}</span>
                      <span className="block text-sm text-muted-foreground">{desc || p.specialty}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">{t("surgical.complexity")}: {p.complexity}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-3">
        <Button
          disabled={!selected || create.isPending}
          data-testid="surgical-start-inquiry"
          onClick={() => {
            void create.mutateAsync({ market, procedureId: selected, preferredLanguage: ar ? "ar" : "en" }).then((c) => setCreatedId(c.id));
          }}
        >
          {t("surgical.startInquiry")}
        </Button>
        {createdId ? (
          <Button asChild variant="outline" data-testid="surgical-open-case">
            <Link to={`/surgical-care/cases/${createdId}`}>{t("surgical.openCase")}</Link>
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{t("surgical.assessmentFirst")}</p>
    </div>
  );
}

export default function SurgicalCarePage() {
  return (
    <FeatureGate flag={FLAG}>
      <SurgicalCareBody />
    </FeatureGate>
  );
}
