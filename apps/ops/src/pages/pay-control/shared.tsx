import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { UseQueryResult } from "@tanstack/react-query";
import { CheckCircle2, Hourglass, ShieldAlert, XCircle } from "lucide-react";
import { ApiError } from "@/api/errors";
import { usePccActions, type ControlPlaneDoc, type DryRun } from "@/api/payControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusChip } from "@/components/kit";
import { StepUpNotice } from "@/pages/internal/InternalPages";
import { cn } from "@/lib/utils";

/**
 * One panel state machine for every module: loading, refused (403: not part of this role, the API decided), waiting for an API that WS2 has not shipped yet (404 on a
 * `pendingApi` panel: said plainly, never drawn as zeros), error with retry, then the content.
 */
export function Panel({ id, title, hint, q, pendingApi, actions, children, className }: { id: string; title: string; hint?: string; q?: Array<UseQueryResult<unknown>>; pendingApi?: boolean; actions?: ReactNode; children?: ReactNode; className?: string }) {
  const { t } = useTranslation();
  const bad = q?.find((x) => x.error); const err = bad?.error;
  const loading = !bad && q?.some((x) => x.isLoading);
  const status = err instanceof ApiError ? err.status : 0;
  return (
    <section className={cn("kx-card flex min-w-0 flex-col gap-3 p-4", className)} aria-labelledby={`pcc-${id}-h`} data-testid={`panel-${id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h2 id={`pcc-${id}-h`} className="text-base font-semibold">{title}</h2>{hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}</div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {loading ? <p className="text-sm text-muted-foreground" role="status">{t("pcc.loading")}</p>
        : status === 403 ? <p className="text-sm text-muted-foreground" data-testid={`panel-${id}-forbidden`}>{t("pcc.forbidden")}</p>
        : (status === 404 || status === 501) && pendingApi ? <p className="flex items-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground" data-testid={`panel-${id}-pending-api`}><Hourglass className="h-4 w-4" aria-hidden="true" />{t("pcc.pendingApi")}</p>
        : err ? <div role="alert" className="text-sm"><p className="text-muted-foreground">{err instanceof ApiError ? t(`pcc.errors.${err.code}`, { defaultValue: t("pcc.failed") }) : t("pcc.failed")}</p><Button size="sm" variant="outline" className="mt-2" onClick={() => q?.forEach((x) => void x.refetch())}>{t("pcc.retry")}</Button></div>
        : children}
    </section>
  );
}

export function Empty({ text }: { text?: string }) { const { t } = useTranslation(); return <p className="text-sm text-muted-foreground">{text ?? t("pcc.nothing")}</p>; }

/** Compact responsive table: scrolls inside its own region on a phone, never the page (`relative`: visually hidden labels in cells stay inside the region in RTL). */
export function Table({ caption, head, rows, testid }: { caption: string; head: ReactNode[]; rows: ReactNode[][]; testid?: string }) {
  const { t } = useTranslation();
  if (!rows.length) return <Empty />;
  return (
    <div className="relative max-w-full overflow-x-auto rounded-lg border" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full min-w-[560px] text-sm" data-testid={testid}>
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="bg-muted">{head.map((h, i) => <th key={i} scope="col" className="px-3 py-2 text-start text-xs font-semibold text-muted-foreground">{h || <span className="sr-only">{t("pcc.actionsCol")}</span>}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t" data-testid={testid ? `${testid}-row` : undefined}>{r.map((c, j) => <td key={j} className="px-3 py-2 align-middle">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono text-xs" dir="ltr">{children}</span>;
export function YesNo({ ok, label }: { ok: boolean; label: string }) {
  const { t } = useTranslation();
  return ok ? <CheckCircle2 className="h-4 w-4 text-success" aria-label={`${label}: ${t("pcc.yes")}`} role="img" /> : <XCircle className="h-4 w-4 text-destructive" aria-label={`${label}: ${t("pcc.no")}`} role="img" />;
}
export const Chip = StatusChip;

/**
 * Maker side of every sensitive change (lifecycle, merchant link, routing order, rollback is separate): the console builds the proposed document, the API dry-runs it
 * (schema, transitions, retirement obligations, eligibility, routing simulation of recent payments), and only a valid dry run can be proposed. The proposal then waits for a
 * SECOND super admin in Governance. The console never applies anything itself.
 */
export function ProposeChange({ title, doc, onClose }: { title: string; doc: ControlPlaneDoc; onClose: () => void }) {
  const { t } = useTranslation(); const act = usePccActions();
  const [reason, setReason] = useState(""); const [ticket, setTicket] = useState("");
  const [dry, setDry] = useState<DryRun | null>(null);
  useEffect(() => { act.dryRun.mutate({ doc }, { onSuccess: setDry }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);
  const proposed = act.propose.data;
  return (
    <section className="kx-card mt-3 grid gap-3 border-primary/40 p-4" aria-labelledby="pcc-propose-h" data-testid="propose-change">
      <div className="flex items-start justify-between gap-2"><h3 id="pcc-propose-h" className="text-base font-semibold">{title}</h3><Button size="sm" variant="ghost" onClick={onClose}>{t("pcc.close")}</Button></div>
      <p className="flex items-start gap-2 text-xs text-muted-foreground"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{t("pcc.propose.makerChecker")}</p>
      {act.dryRun.isPending && <p role="status" className="text-sm text-muted-foreground">{t("pcc.propose.checking")}</p>}
      {act.dryRun.error ? <StepUpNotice error={act.dryRun.error} /> : null}
      {dry && (
        <div className="grid gap-2 text-sm" data-testid="dry-run">
          <p>{dry.valid ? <Chip tone="success" data-testid="dry-run-valid">{t("pcc.propose.valid")}</Chip> : <Chip tone="danger" data-testid="dry-run-invalid">{t("pcc.propose.invalid")}</Chip>}</p>
          {dry.errors.length > 0 && <ul className="list-disc space-y-1 ps-5 text-destructive" data-testid="dry-run-errors">{dry.errors.map((e) => <li key={e} dir="ltr" className="text-start">{e}</li>)}</ul>}
          {dry.lifecycle.map((l) => <p key={l.id}><Mono>{l.id}</Mono>: {t(`pcc.lifecycle.${l.from ?? "NEW"}`, { defaultValue: l.from ?? "-" })} → {t(`pcc.lifecycle.${l.to}`, { defaultValue: l.to })}</p>)}
          {dry.valid && <p className="text-muted-foreground" data-testid="dry-run-impact">{t("pcc.propose.impact", { simulated: dry.simulated, changed: dry.changed, rejected: dry.newlyRejected })}</p>}
        </div>
      )}
      {proposed ? (
        <p role="status" className="rounded-lg bg-success-soft p-3 text-sm text-success" data-testid="proposed">{t("pcc.propose.done", { version: proposed.version })}</p>
      ) : (
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); act.propose.mutate({ doc, reason: reason.trim(), ticket: ticket.trim() || undefined }); }}>
          <div className="sm:col-span-2"><Label htmlFor="pcc-reason">{t("pcc.propose.reason")}</Label><Textarea id="pcc-reason" required minLength={10} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="propose-reason" /></div>
          <div><Label htmlFor="pcc-ticket">{t("pcc.propose.ticket")}</Label><Input id="pcc-ticket" dir="ltr" maxLength={80} value={ticket} onChange={(e) => setTicket(e.target.value)} /></div>
          <div className="sm:col-span-3 flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!dry?.valid || reason.trim().length < 10 || act.propose.isPending} data-testid="propose-submit">{t("pcc.propose.submit")}</Button>
            <StepUpNotice error={act.propose.error} />
          </div>
        </form>
      )}
    </section>
  );
}
