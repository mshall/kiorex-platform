import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CardSkeleton, ErrorState } from "@/components/states";
import { PageHeader, StatusChip } from "@/components/kit";
import { rawApi } from "@/api/client";
import { ApiError } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { formatDateTime } from "@/lib/format";

const LANES = ["ALL", "ORDINARY", "CLINICAL_SAFETY", "PRIVACY", "SECURITY", "IDENTITY", "FINANCIAL"];
interface Row { id: string; lane: string; severity: string; category: string; status: string; overdue: boolean; resolveDueAt: string; version: number }
interface Detail extends Row { summary: string; outcome: string | null; events: { type: string; note: string | null; at: string }[]; evidence: { kind: string; ref: string }[] }
const BASE = "/admin/resolution/cases";

function Panel({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const { stepUp } = useAuth();
  const q = useQuery({ queryKey: ["rc", id], retry: 0, queryFn: () => rawApi<Detail>("GET", `${BASE}/${id}`) });
  const [note, setNote] = useState("");
  const [ref, setRef] = useState("");
  const [outcome, setOutcome] = useState("");
  const m = useMutation({ mutationFn: ([path, body]: [string, unknown]) => rawApi("POST", `${BASE}/${id}/${path}`, body), onSuccess: () => { setNote(""); setRef(""); return qc.invalidateQueries({ queryKey: ["rc"] }); } });
  if (q.isLoading) return <CardSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const c = q.data!;
  const code = m.error instanceof ApiError ? m.error.code : m.error ? "ERROR" : null;
  const working = c.status === "OPEN" || c.status === "IN_PROGRESS";
  return (
    <section className="kx-card space-y-4 p-5" aria-labelledby="rc-case" data-testid="rc-panel">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="rc-case" className="text-lg font-semibold">{t(`rc.lane.${c.lane}`)} · <bdi dir="ltr">{c.id}</bdi></h2><Button variant="ghost" onClick={onClose}>{t("rc.close")}</Button></div>
      <p><bdi>{c.summary}</bdi></p>
      {c.outcome && <p><span className="font-medium">{t("rc.outcome")}: </span><bdi>{c.outcome}</bdi></p>}
      <h3 className="font-semibold">{t("rc.history")}</h3>
      <ul className="text-sm">{c.events.map((e, i) => <li key={i}><bdi dir="ltr">{e.type}</bdi> · {formatDateTime(e.at, i18n.language)}{e.note && <> · <bdi>{e.note}</bdi></>}</li>)}{c.evidence.map((v, i) => <li key={`v${i}`}><bdi dir="ltr">{v.kind}: {v.ref}</bdi></li>)}</ul>
      {code && <p role="alert" className="text-sm font-medium text-destructive">{t("rc.failed", { code })}{code === "STEP_UP_REQUIRED" && stepUp && <Button variant="outline" size="sm" className="ms-2" onClick={() => void stepUp(window.location.pathname)}>{t("rc.stepUp")}</Button>}</p>}
      {working && <Button disabled={m.isPending} onClick={() => m.mutate(["take", { version: c.version }])}>{t("rc.take")}</Button>}
      <div className="space-y-2"><Label htmlFor="rc-note">{t("rc.note")}</Label><Textarea id="rc-note" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!note.trim() || m.isPending} onClick={() => m.mutate(["notes", { note }])}>{t("rc.internal")}</Button><Button variant="outline" disabled={!note.trim() || m.isPending} onClick={() => m.mutate(["notes", { note, patientVisible: true }])}>{t("rc.reply")}</Button></div></div>
      {working && <>
        <div className="flex flex-wrap items-end gap-2"><div className="space-y-1"><Label htmlFor="rc-ref">{t("rc.evidence")}</Label><Input id="rc-ref" dir="ltr" value={ref} maxLength={200} onChange={(e) => setRef(e.target.value)} /></div><Button variant="outline" disabled={ref.trim().length < 3 || m.isPending} onClick={() => m.mutate(["evidence", { kind: "DOCUMENT", ref: ref.trim() }])}>{t("rc.addEvidence")}</Button></div>
        <div className="space-y-2"><Label htmlFor="rc-out">{t("rc.outcome")}</Label><Textarea id="rc-out" value={outcome} maxLength={2000} onChange={(e) => setOutcome(e.target.value)} /><Button disabled={outcome.trim().length < 10 || m.isPending} onClick={() => m.mutate(["propose", { version: c.version, outcome }])}>{t("rc.propose")}</Button></div>
      </>}
      {c.status === "AWAITING_APPROVAL" && <div className="flex flex-wrap gap-2"><Button disabled={m.isPending} onClick={() => m.mutate(["decision", { version: c.version, decision: "APPROVE" }])}>{t("rc.approve")}</Button><Button variant="outline" disabled={m.isPending} onClick={() => m.mutate(["decision", { version: c.version, decision: "REJECT" }])}>{t("rc.reject")}</Button></div>}
    </section>
  );
}

export default function ResolutionPage() {
  const { t, i18n } = useTranslation();
  const [lane, setLane] = useState("ALL");
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["rc", "queue", lane], retry: 0, queryFn: () => rawApi<Row[]>("GET", `${BASE}${lane === "ALL" ? "" : `?lane=${lane}`}`) });
  return (
    <div className="space-y-4">
      <PageHeader title={t("rc.title")} hint={t("rc.hint")} />
      <div className="space-y-1"><Label htmlFor="rc-lane">{t("rc.filter")}</Label><select id="rc-lane" className="min-h-10 rounded-lg border bg-background px-3 text-sm" value={lane} onChange={(e) => setLane(e.target.value)}>{LANES.map((l) => <option key={l} value={l}>{t(`rc.lane.${l}`)}</option>)}</select></div>
      {q.isLoading ? <CardSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !q.data?.length ? <p className="text-sm text-muted-foreground">{t("rc.empty")}</p> : (
        <ul className="space-y-2">{q.data.map((r) => (
          <li key={r.id}><button type="button" className="kx-card flex w-full flex-wrap items-center gap-2 p-3 text-start" onClick={() => setOpen(r.id)} aria-label={t("rc.open", { id: r.id })}>
            <StatusChip tone={r.severity === "CRITICAL" || r.severity === "HIGH" ? "danger" : "neutral"}><bdi dir="ltr">{r.severity}</bdi></StatusChip><span className="font-medium">{t(`rc.lane.${r.lane}`)}</span><bdi dir="ltr" className="text-sm">{r.category}</bdi><StatusChip tone="info">{t(`rc.status.${r.status}`)}</StatusChip>{r.overdue && <StatusChip tone="warning">{t("rc.overdue")}</StatusChip>}<span className="ms-auto text-xs text-muted-foreground">{t("rc.due", { date: formatDateTime(r.resolveDueAt, i18n.language) })}</span>
          </button></li>
        ))}</ul>
      )}
      {open && <Panel key={open} id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
