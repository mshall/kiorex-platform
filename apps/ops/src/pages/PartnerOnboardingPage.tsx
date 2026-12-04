import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Hand } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/api/errors";
import { useEnterprisePolicyAdvice, usePartnerConnections } from "@/api/partnerOnboarding";
import { CardSkeleton, ErrorState } from "@/components/states";
import { DataTable } from "@/components/DataTable";
import { PageHeader, StatusChip, type Tone } from "@/components/kit";
import { EnrolmentCodesPanel } from "@/components/EnrolmentCodesPanel";
import { formatDateTime } from "@/lib/format";
import { useSiteLead, useSiteLeadSettings } from "@/api/siteLeads";
import { enrolKindForLead } from "@/lib/leadOnboarding";

export const PARTNER_TONE: Record<string, Tone> = { SUBMITTED: "info", IN_REVIEW: "info", CHANGES_REQUESTED: "warning", AWAITING_APPROVAL: "brand", APPROVED: "brand", LIVE: "success", PAUSED: "warning", REJECTED: "danger" };

/** Partner onboarding queue: standalone organisations asking to connect to the marketplace. The highlighted column is what a human still has to do. */
export default function PartnerOnboardingPage() {
  const { t, i18n } = useTranslation(); const nav = useNavigate(); const q = usePartnerConnections();
  const leadId = useSearchParams()[0].get("lead") ?? "";
  return (
    <div>
      <PageHeader title={t("pob.title")} hint={t("pob.hint")} />
      {leadId ? <FromLead leadId={leadId} /> : <EnrolmentCodesPanel />}
      <ModeDEnterprisePanel />
      {q.isLoading ? <CardSkeleton rows={3} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
        <DataTable caption={t("pob.title")} rows={q.data!} rowKey={(r) => r.id} empty={t("pob.none")} onRowClick={(r) => nav(`/partner-onboarding/${r.id}`)} columns={[
          { key: "o", header: t("pob.partner"), cell: (r) => <div><Link to={`/partner-onboarding/${r.id}`} className="font-bold hover:underline focus-visible:underline" dir="auto" onClick={(e) => e.stopPropagation()}>{i18n.language.startsWith("ar") && r.nameAr ? r.nameAr : r.name}</Link><div className="text-xs text-muted-foreground">{t(`pob.kind.${r.kind}`)} · {r.market}</div></div> },
          { key: "s", header: t("pob.status"), cell: (r) => <StatusChip tone={PARTNER_TONE[r.status] ?? "neutral"}>{t(`pob.st.${r.status}`)}</StatusChip> },
          { key: "p", header: t("pob.progress"), cell: (r) => <span className="kx-label-num" data-testid={`pob-progress-${r.id}`}>{r.progress}%</span> },
          { key: "h", header: t("pob.humanNeeded"), cell: (r) => r.humanActions.length ? <Badge variant="warning" className="gap-1" data-testid="pob-human-flag"><Hand className="h-3 w-3" aria-hidden="true" />{r.humanActions.map((k) => t(`pob.step.${k}.title`)).join(" · ")}</Badge> : <span className="text-xs text-muted-foreground">-</span> },
          { key: "c", header: t("pob.created"), cell: (r) => <span className="whitespace-nowrap text-xs">{formatDateTime(r.createdAt, i18n.language)}</span> },
        ]} />
      )}
    </div>
  );
}

/** Mode D: advisory multi-vertical policy merge — never creates a LIVE connection. */
function ModeDEnterprisePanel() {
  const { t } = useTranslation();
  const advice = useEnterprisePolicyAdvice();
  const [picked, setPicked] = useState<string[]>(["CLINIC", "PHARMACY"]);
  const [summary, setSummary] = useState<string | null>(null);
  const toggle = (k: string) => setPicked((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));
  return (
    <section className="mb-4 rounded-2xl border bg-card p-4" data-testid="pob-mode-d" aria-labelledby="mode-d-title">
      <h2 id="mode-d-title" className="text-sm font-semibold">{t("pob.modeD.title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("pob.modeD.hint")}</p>
      <div className="mt-2 flex flex-wrap gap-3 text-sm">
        {["CLINIC", "NURSE", "PHARMACY", "LAB", "RADIOLOGY", "DENTAL"].map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input type="checkbox" checked={picked.includes(k)} onChange={() => toggle(k)} data-testid={`mode-d-${k}`} />
            {t(`pob.kind.${k}`)}
          </label>
        ))}
      </div>
      <Button
        className="mt-3"
        size="sm"
        variant="outline"
        disabled={advice.isPending || picked.length < 2}
        data-testid="act-mode-d"
        onClick={() =>
          advice.mutate(
            { verticals: picked, organizationType: "MULTI_VERTICAL", operatingMode: "COMBINED" },
            {
              onSuccess: (r) => {
                setSummary(`${r.organizationType}: ${r.credentials.filter((c) => c.required).map((c) => c.registry ? `${c.key}/${c.registry}` : c.key).join(", ")}`);
                toast.success(t("pob.modeD.done"));
              },
              onError: (e) => toast.error(e instanceof ApiError ? t(`pob.err.${e.code}`, { defaultValue: e.message }) : t("pob.err.generic")),
            },
          )
        }
      >
        {t("pob.modeD.run")}
      </Button>
      {summary && <p className="mt-2 text-xs text-muted-foreground" dir="ltr" data-testid="mode-d-summary">{summary} · {t("pob.policy.manualReview")}</p>}
    </section>
  );
}

/** "Start onboarding" from a join request: the request is read with the user's own token (the URL carries only its id), shown as a banner, and the code form opens with the kind and label filled. Nothing is created until the user presses Create. */
function FromLead({ leadId }: { leadId: string }) {
  const { t, i18n } = useTranslation(); const lead = useSiteLead(leadId); const settings = useSiteLeadSettings();
  if (lead.isLoading) return <CardSkeleton rows={2} />;
  const d = lead.data; const cfg = settings.data?.config; const lang = i18n.language.startsWith("ar") ? "ar" : "en";
  if (!d) return <><p role="alert" className="mb-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm" data-testid="lead-onboarding-failed">{t("siteLeads.onboardingLoadFailed")}</p><EnrolmentCodesPanel /></>;
  const kind = enrolKindForLead(d.providerType); const typeLabel = cfg?.providerTypes.find((x) => x.key === d.providerType)?.[lang] ?? d.providerType;
  return (
    <>
      <section className="mb-4 rounded-2xl border border-primary/30 bg-primary/5 p-4" data-testid="lead-onboarding-banner" aria-labelledby="lead-onb-title">
        <h2 id="lead-onb-title" className="text-sm font-bold">{t("siteLeads.onboardingBanner", { ref: d.ref })}</h2>
        <p className="mt-1 text-sm" dir="auto">{t("siteLeads.onboardingBannerBody", { name: d.legalName, type: typeLabel, mode: t(`siteLeads.modeLong${d.mode}`) })}</p>
        {kind ? null : <p className="mt-1 text-xs text-muted-foreground">{t("siteLeads.onboardingKindOther")}</p>}
        <Link to={`/leads/${d.id}`} className="mt-2 inline-block text-sm font-medium underline">{t("siteLeads.onboardingBannerOpen")}</Link>
      </section>
      <EnrolmentCodesPanel key={d.id} prefill={{ kind, label: d.legalName }} />
    </>
  );
}
