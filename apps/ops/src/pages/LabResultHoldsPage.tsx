import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/api/errors";
import { useDecideHold, useLabHolds, useResendHoldNotice, type HoldStatus, type LabHold } from "@/api/labHolds";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { PageHeader, StatusChip, type Tone } from "@/components/kit";
import { formatDateTime } from "@/lib/format";

const FILTERS: HoldStatus[] = ["HELD", "DELIVERED", "REJECTED"];
const TONE: Record<HoldStatus, Tone> = { HELD: "warning", DELIVERED: "success", REJECTED: "neutral" };
const NOTICE_TONE: Record<LabHold["labNotice"], Tone> = { PENDING: "info", SENT: "success", FAILED: "danger" };

/**
 * G-P1-07: lab results held because they named an account other than the one that placed the order (Lab merges). Super admin decides: deliver to the order's account
 * or reject. Opaque ids only. Every action is audited on the API and the laboratory is told.
 */
export default function LabResultHoldsPage() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<HoldStatus>("HELD");
  const q = useLabHolds(status); const decide = useDecideHold(); const resend = useResendHoldNotice();
  const [act, setAct] = useState<{ hold: LabHold; decision: "DELIVER" | "REJECT" } | null>(null); const [note, setNote] = useState("");
  const errText = (e: unknown) => { const code = e instanceof ApiError ? e.code : ""; const k = `labHold.err.${code}`; return code && t(k) !== k ? t(k) : t("labHold.err.generic"); };
  const submit = () => act && decide.mutate({ id: act.hold.id, decision: act.decision, note: note.trim() }, { onSuccess: () => { toast.success(t("labHold.done")); setAct(null); setNote(""); }, onError: (e) => toast.error(errText(e)) });
  return (
    <div data-testid="lab-holds-page">
      <PageHeader title={t("labHold.title")} hint={t("labHold.hint")} icon={<ShieldAlert />} />
      <p className="mb-4 rounded-lg border bg-muted/40 p-3 text-sm" data-testid="lab-hold-privacy">{t("labHold.privacy")}</p>
      <div className="mb-4 flex flex-wrap gap-2" role="group">
        {FILTERS.map((f) => <Button key={f} size="sm" variant={f === status ? "default" : "outline"} aria-pressed={f === status} onClick={() => setStatus(f)} data-testid={`lab-hold-filter-${f}`}>{t(`labHold.filter.${f}`)}</Button>)}
      </div>
      {q.isLoading ? <CardSkeleton rows={2} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !q.data?.length ? <EmptyState title={t("labHold.none")} /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[48rem] text-sm"><thead><tr className="border-b text-xs text-muted-foreground">{["held", "order", "report", "merge", "notice", "status", "action"].map((k) => <th key={k} scope="col" className="py-2 pe-3 text-start font-medium">{t(`labHold.col.${k}`)}</th>)}</tr></thead>
          <tbody>{q.data.map((h) => (
            <tr key={h.id} className="border-b" data-testid="lab-hold-row" data-status={h.status}>
              <td className="py-2 pe-3">{formatDateTime(h.heldAt, i18n.language)}</td>
              <td className="py-2 pe-3" dir="ltr">{h.orderId}</td>
              <td className="py-2 pe-3" dir="ltr">{h.reportId} (v{h.reportVersion})</td>
              <td className="py-2 pe-3" dir="ltr">{h.mergeId ?? "-"}</td>
              <td className="py-2 pe-3"><StatusChip tone={NOTICE_TONE[h.labNotice]}>{t(`labHold.notice.${h.labNotice}`)}</StatusChip></td>
              <td className="py-2 pe-3"><StatusChip tone={TONE[h.status]}>{t(`labHold.filter.${h.status}`)}</StatusChip></td>
              <td className="py-2 pe-3"><div className="flex flex-wrap gap-2">
                {h.status === "HELD" && <><Button size="sm" onClick={() => { setNote(""); setAct({ hold: h, decision: "DELIVER" }); }} data-testid="lab-hold-deliver">{t("labHold.deliver")}</Button>
                  <Button size="sm" variant="outline" onClick={() => { setNote(""); setAct({ hold: h, decision: "REJECT" }); }} data-testid="lab-hold-reject">{t("labHold.reject")}</Button></>}
                {h.labNotice !== "SENT" && <Button size="sm" variant="outline" disabled={resend.isPending} onClick={() => resend.mutate(h.id, { onSuccess: () => toast.success(t("labHold.resent")), onError: (e) => toast.error(errText(e)) })} data-testid="lab-hold-resend">{t("labHold.resend")}</Button>}
              </div></td>
            </tr>))}</tbody></table></div>)}
      <Dialog open={!!act} onOpenChange={(o) => !o && setAct(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{act ? t(`labHold.dialogTitle.${act.decision}`) : ""}</DialogTitle><DialogDescription>{act ? t(`labHold.dialogBody.${act.decision}`) : ""}</DialogDescription></DialogHeader>
          <Label className="flex flex-col gap-2">{t("labHold.noteLabel")}<Textarea value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} data-testid="lab-hold-note" /></Label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAct(null)}>{t("labHold.cancel")}</Button>
            <Button onClick={submit} disabled={note.trim().length < 3 || decide.isPending} data-testid="lab-hold-confirm">{t("labHold.confirm")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
