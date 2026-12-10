import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardSkeleton, ErrorState } from "@/components/states";
import { PageHeader } from "@/components/kit";
import { ApiError } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { type Proof, useProofAction, useQualification } from "@/api/qualification";

/** `/qualification`: V4.3 items 89-90. The API derives every level and enforces the second approver. */
export default function QualificationPage() {
  const { t, i18n } = useTranslation();
  const q = useQualification(); const act = useProofAction(); const { stepUp } = useAuth();
  const run = (id: string, action: "approve" | "revoke") => act.mutate({ id, action }, {
    onSuccess: () => toast.success(t("qual.done")),
    onError: (e) => {
      if (e instanceof ApiError && e.code === "STEP_UP_REQUIRED") { toast.message(t("qual.stepUp")); void stepUp?.("/qualification"); return; }
      toast.error(e instanceof ApiError ? e.code : String(e));
    },
  });
  const card = (key: string, name: string, status: string, note: string | null, evidence: Proof[]) => (
    <li key={key} className="kx-card space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><bdi className="font-medium">{name}</bdi><span className="text-sm">{t(`qual.status.${status}`)}</span></div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      {evidence.filter((p) => !p.revokedAt).map((p) => (
        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>{t(`qual.status.${p.level}`)} · <bdi className="font-mono break-all">{p.evidenceRef}</bdi>{!p.approvedAt && ` · ${t("qual.pending")}`}</span>
          <span className="flex gap-2">
            {!p.approvedAt && <Button size="sm" disabled={act.isPending} onClick={() => run(p.id, "approve")}>{t("qual.approve")}</Button>}
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => run(p.id, "revoke")}>{t("qual.revoke")}</Button>
          </span>
        </div>
      ))}
    </li>
  );
  const d = q.data;
  return (
    <div className="space-y-6" data-testid="ops-qualification">
      <PageHeader title={t("qual.title")} hint={t("qual.hint")} icon={<ShieldCheck />} />
      {q.isLoading ? <CardSkeleton rows={4} /> : !d ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (<>
        <section aria-labelledby="qual-dev" className="space-y-3">
          <h2 id="qual-dev" className="text-base font-semibold">{t("qual.devices")}</h2>
          {d.devices.length ? <ul className="grid gap-3 md:grid-cols-2">{d.devices.map((x) => card(x.id, `${x.manufacturer} ${x.model} ${x.firmware}`, x.level, x.knownLimitations, x.evidence))}</ul> : <p className="text-sm text-muted-foreground">{t("qual.none")}</p>}
        </section>
        <section aria-labelledby="qual-int" className="space-y-3">
          <h2 id="qual-int" className="text-base font-semibold">{t("qual.integrations")}</h2>
          <ul className="grid gap-3 md:grid-cols-2">{d.integrations.map((x) => card(x.key, i18n.language.startsWith("ar") ? x.label.ar : x.label.en, x.status, `${t("qual.owner")}: ${x.owner ?? t("qual.noOwner")}${x.knownLimitations ? ` · ${x.knownLimitations}` : ""}`, x.evidence))}</ul>
        </section>
      </>)}
    </div>
  );
}
