import { useTranslation } from "react-i18next";
import { FlaskConical, Lock } from "lucide-react";
import { useLabFacilityQueue } from "@/api/labFacilities";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { PageHeader, StatusChip } from "@/components/kit";

/**
 * Lab facilities and accreditation, as patients see them. Read only: a lab is shown as accredited only when the Lab's own verification state sent a VERIFIED, unexpired record.
 * Nothing here approves, edits or ranks; commission plays no part. Approve and reject in the Lab (maker-checker).
 */
export default function LabFacilitiesPage() {
  const { t, i18n } = useTranslation(); const q = useLabFacilityQueue();
  const date = (iso: string | null) => (iso ? new Intl.DateTimeFormat(i18n.language.startsWith("ar") ? "ar-EG" : "en-GB", { dateStyle: "medium" }).format(new Date(iso)) : "-");
  return (
    <div data-testid="lab-facilities-page">
      <PageHeader title={t("labFac.title")} hint={t("labFac.hint")} icon={<FlaskConical />} />
      <p className="mb-4 flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm" data-testid="lab-fac-readonly"><Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{t("labFac.readOnly")}</p>
      {q.isLoading ? <CardSkeleton rows={2} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !q.data?.length ? <EmptyState title={t("labFac.none")} /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-sm"><thead><tr className="border-b text-start text-xs text-muted-foreground">{["lab", "state", "body", "until", "shown"].map((k) => <th key={k} scope="col" className="py-2 pe-3 text-start font-medium">{t(`labFac.col.${k}`)}</th>)}</tr></thead>
          <tbody>{q.data.map((r) => (
            <tr key={r.labId} className="border-b" data-testid="lab-fac-row" data-verification={r.verification}>
              <th scope="row" className="py-2 pe-3 text-start font-medium"><bdi>{r.name ?? r.labId}</bdi><div className="text-xs font-normal text-muted-foreground" dir="ltr">{r.labId}</div></th>
              <td className="py-2 pe-3"><StatusChip tone={r.verification === "VERIFIED" ? "success" : r.verification === "NOT_VERIFIED" ? "neutral" : "danger"}>{t(`labFac.state.${r.verification}`)}</StatusChip></td>
              <td className="py-2 pe-3"><bdi>{r.accreditationBody ?? "-"}</bdi></td>
              <td className="py-2 pe-3">{date(r.accreditationValidUntil)}</td>
              <td className="py-2 pe-3"><StatusChip tone={r.shownAs === "VERIFIED" ? "success" : "warning"}>{r.shownAs === "VERIFIED" ? t("labFac.shown.VERIFIED") : t("labFac.shown.NOT_VERIFIED")}</StatusChip></td>
            </tr>))}</tbody></table></div>)}
    </div>
  );
}
