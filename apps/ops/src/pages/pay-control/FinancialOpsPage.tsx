import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useAttempts, useDisputes, useDisputesDue, useInbox, usePaymentsDashboard, usePayouts, usePccActions, useReconExceptions, useReconRuns, useRefunds, useSettlementFiles, useStatements, useTransaction, useTransactions } from "@/api/payControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { num, when } from "@/components/dash/Dash";
import { money } from "@/lib/payControl";
import { StepUpNotice } from "@/pages/internal/InternalPages";
import { Chip, Empty, Mono, Panel, Table } from "./shared";

export const FIN_VIEWS = ["transactions", "attempts", "refunds", "disputes", "settlements", "payouts", "reconciliation", "exceptions", "statements"] as const;
type View = (typeof FIN_VIEWS)[number];
type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "-" : String(v));
const n = (v: unknown) => (typeof v === "number" ? v : null);
const stTone = (v: unknown) => { const x = String(v ?? ""); return (/SUCC|PAID|CONFIRMED|RECONCILED|WON|PROCESSED|CAPTURED/.test(x) ? "success" : /FAIL|DEAD|LOST|RETURNED|REJECT/.test(x) ? "danger" : /UNKNOWN|OPEN|PENDING|REQUESTED|PROCESSING|SUBMITTED/.test(x) ? "warning" : "neutral") as "success" | "danger" | "warning" | "neutral"; };

/** Financial operations (mandate sections 22, 30, 33): one view at a time, each over its WS2 API. Rows carry references and amounts only, never a payer's name, card or diagnosis. */
export default function FinancialOpsPage() {
  const { t } = useTranslation(); const [sp, setSp] = useSearchParams();
  const view = (FIN_VIEWS as readonly string[]).includes(sp.get("view") ?? "") ? (sp.get("view") as View) : "transactions";
  return (
    <div className="grid gap-4" data-testid="pcc-operations">
      <div role="tablist" aria-label={t("pcc.fin.views")} className="flex flex-wrap gap-1.5">
        {FIN_VIEWS.map((v) => <button key={v} role="tab" type="button" aria-selected={view === v} aria-controls="fin-view" id={`fin-tab-${v}`} onClick={() => setSp({ view: v })} data-testid={`fin-${v}`}
          className={`min-h-10 rounded-full border px-3 text-sm ${view === v ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}>{t(`pcc.fin.${v}`)}</button>)}
      </div>
      <div id="fin-view" role="tabpanel" aria-labelledby={`fin-tab-${view}`}>
        {view === "transactions" && <Transactions />}
        {view === "attempts" && <Attempts />}
        {view === "refunds" && <Refunds />}
        {view === "disputes" && <Disputes />}
        {view === "settlements" && <Settlements />}
        {view === "payouts" && <Payouts />}
        {view === "reconciliation" && <Reconciliation />}
        {view === "exceptions" && <Exceptions />}
        {view === "statements" && <Statements />}
      </div>
    </div>
  );
}

function Transactions() {
  const { t, i18n } = useTranslation(); const [f, setF] = useState({ q: "", status: "" }); const [qs, setQs] = useState(""); const [open, setOpen] = useState<string | null>(null);
  const q = useTransactions(qs); const one = useTransaction(open);
  return (
    <div className="grid gap-4">
      <Panel id="transactions" title={t("pcc.fin.transactions")} hint={t("pcc.fin.transactionsHint")} q={[q]} pendingApi>
        <form role="search" className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setQs(new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString()); }}>
          <div><Label htmlFor="tx-q">{t("pcc.fin.search")}</Label><Input id="tx-q" dir="ltr" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="pay_… / prd_…" /></div>
          <div><Label htmlFor="tx-st">{t("pcc.col.status")}</Label><select id="tx-st" className="h-10 rounded-md border bg-background px-2 text-sm" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">{t("pcc.all")}</option>{["PROCESSING", "AUTHORIZED", "SUCCEEDED", "FAILED", "UNKNOWN", "REFUNDED", "CANCELED"].map((x) => <option key={x} value={x}>{t(`pcc.status.${x}`)}</option>)}</select></div>
          <Button type="submit" variant="outline">{t("pcc.filter")}</Button>
        </form>
        {q.data && <Table testid="tx" caption={t("pcc.fin.transactions")} head={[t("pcc.col.payment"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.account"), t("pcc.col.merchant"), t("pcc.col.when"), ""]}
          rows={q.data.items.map((r) => [<Mono key="i">{s(r.id)}</Mono>, money(n(r.amountMinor), s(r.currency), i18n.language), <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${s(r.status)}`, { defaultValue: s(r.status) })}</Chip>, <Mono key="a">{s(r.providerAccountId)}</Mono>, <Mono key="m">{s(r.merchantId)}</Mono>, when(r.createdAt as string, i18n.language),
            <Button key="o" size="sm" variant="outline" onClick={() => setOpen(s(r.id))}>{t("pcc.open")}</Button>])} />}
      </Panel>
      {open && (
        <Panel id="transaction" title={t("pcc.fin.detail", { id: open })} hint={t("pcc.fin.detailHint")} q={[one]} pendingApi actions={<Button size="sm" variant="ghost" onClick={() => setOpen(null)}>{t("pcc.close")}</Button>}>
          {one.data && (
            <div className="grid gap-3 text-sm">
              {(["attempts", "refunds", "disputes", "ledger"] as const).map((k) => (
                <div key={k}><h3 className="mb-1 font-semibold">{t(`pcc.fin.part.${k}`)}</h3>
                  <Table testid={`tx-${k}`} caption={t(`pcc.fin.part.${k}`)} head={[t("pcc.col.reference"), t("pcc.col.status"), t("pcc.col.amount"), t("pcc.col.when")]}
                    rows={((one.data[k] as Row[] | undefined) ?? []).map((r) => [<Mono key="i">{s(r.id ?? r.txId)}</Mono>, s(r.state ?? r.status ?? r.kind), money(n(r.amountMinor), s(r.currency ?? one.data.currency), i18n.language), when((r.createdAt ?? r.startedAt) as string, i18n.language)])} />
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

function Attempts() {
  const { t, i18n } = useTranslation(); const [state, setState] = useState("UNKNOWN"); const q = useAttempts(state || undefined); const act = usePccActions();
  return (
    <Panel id="attempts" title={t("pcc.fin.attempts")} hint={t("pcc.fin.attemptsHint")} q={[q]}
      actions={<Button size="sm" variant="outline" disabled={act.resolveUnknown.isPending} onClick={() => act.resolveUnknown.mutate()} data-testid="resolve-unknown">{t("pcc.fin.resolveUnknown")}</Button>}>
      <div className="max-w-xs"><Label htmlFor="at-st">{t("pcc.col.status")}</Label><select id="at-st" className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={state} onChange={(e) => setState(e.target.value)}><option value="">{t("pcc.all")}</option>{["STARTED", "PENDING", "SUCCEEDED", "FAILED", "UNKNOWN"].map((x) => <option key={x} value={x}>{t(`pcc.status.${x}`)}</option>)}</select></div>
      {act.resolveUnknown.isSuccess && <p role="status" className="text-sm text-success">{t("pcc.fin.resolveAsked")}</p>}
      <StepUpNotice error={act.resolveUnknown.error} />
      {q.data && <Table testid="attempts" caption={t("pcc.fin.attempts")} head={[t("pcc.col.attempt"), t("pcc.col.payment"), t("pcc.col.operation"), t("pcc.col.account"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.failure"), t("pcc.col.when")]}
        rows={q.data.map((a) => [<Mono key="i">{a.id}</Mono>, <Mono key="p">{a.paymentId}</Mono>, a.operation, <Mono key="a">{a.providerAccountId}</Mono>, money(a.amountMinor, a.currency, i18n.language), <Chip key="s" tone={stTone(a.state)}>{t(`pcc.status.${a.state}`, { defaultValue: a.state })}</Chip>, <Mono key="f">{a.failureClass ?? "-"}</Mono>, when(a.startedAt, i18n.language)])} />}
      <p className="text-xs text-muted-foreground">{t("pcc.fin.unknownNote")}</p>
    </Panel>
  );
}

function Refunds() {
  const { t, i18n } = useTranslation(); const q = useRefunds(); const pd = usePaymentsDashboard();
  return (
    <div className="grid gap-4">
      <Panel id="refunds-summary" title={t("pcc.fin.refundsByStatus")} q={[pd]}>
        {pd.data && <Table testid="refund-status" caption={t("pcc.fin.refundsByStatus")} head={[t("pcc.col.status"), t("pcc.col.count"), t("pcc.col.amount")]} rows={pd.data.refunds.map((r) => [<Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${r.status}`, { defaultValue: r.status })}</Chip>, num(r._count), money(r._sum.amountMinor, "EGP", i18n.language)])} />}
      </Panel>
      <Panel id="refunds" title={t("pcc.fin.refunds")} hint={t("pcc.fin.refundsHint")} q={[q]} pendingApi>
        {q.data && <Table testid="refunds" caption={t("pcc.fin.refunds")} head={[t("pcc.col.reference"), t("pcc.col.payment"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.when")]} rows={q.data.map((r) => [<Mono key="i">{s(r.id)}</Mono>, <Mono key="p">{s(r.paymentId)}</Mono>, money(n(r.amountMinor), s(r.currency ?? "EGP"), i18n.language), <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${s(r.status)}`, { defaultValue: s(r.status) })}</Chip>, when(r.createdAt as string, i18n.language)])} />}
      </Panel>
    </div>
  );
}

function Disputes() {
  const { t, i18n } = useTranslation(); const q = useDisputes(); const due = useDisputesDue();
  const rows = (d: Row[]) => d.map((r) => [<Mono key="i">{s(r.id)}</Mono>, <Mono key="p">{s(r.paymentId)}</Mono>, money(n(r.amountMinor), s(r.currency), i18n.language), <Chip key="s" tone={stTone(r.state)}>{t(`pcc.status.${s(r.state)}`, { defaultValue: s(r.state) })}</Chip>, <Mono key="r">{s(r.reasonCode)}</Mono>, when(r.evidenceDueAt as string, i18n.language)]);
  const head = [t("pcc.col.reference"), t("pcc.col.payment"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.reason"), t("pcc.col.evidenceDue")];
  return (
    <div className="grid gap-4">
      <Panel id="disputes-due" title={t("pcc.fin.disputesDue")} hint={t("pcc.fin.disputesDueHint")} q={[due]}>{due.data && <Table testid="disputes-due" caption={t("pcc.fin.disputesDue")} head={head} rows={rows(due.data)} />}</Panel>
      <Panel id="disputes" title={t("pcc.fin.disputes")} q={[q]}>{q.data && <Table testid="disputes" caption={t("pcc.fin.disputes")} head={head} rows={rows(q.data)} />}</Panel>
    </div>
  );
}

function Settlements() {
  const { t, i18n } = useTranslation(); const q = useSettlementFiles();
  return <Panel id="settlements" title={t("pcc.fin.settlements")} hint={t("pcc.fin.settlementsHint")} q={[q]}>{q.data && <Table testid="settlements" caption={t("pcc.fin.settlements")} head={[t("pcc.col.reference"), t("pcc.col.psp"), t("pcc.col.lines"), t("pcc.col.status"), t("pcc.col.when")]} rows={q.data.map((r) => [<Mono key="i">{s(r.id)}</Mono>, s(r.psp), num(n(r.lineCount ?? r.lines)), <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${s(r.status)}`, { defaultValue: s(r.status) })}</Chip>, when((r.importedAt ?? r.createdAt) as string, i18n.language)])} />}</Panel>;
}

function Payouts() {
  const { t, i18n } = useTranslation(); const q = usePayouts(); const pd = usePaymentsDashboard();
  const list = q.data ?? (q.error ? (pd.data?.payouts ?? []) : []);
  return (
    <Panel id="payouts" title={t("pcc.fin.payouts")} hint={t(q.error ? "pcc.fin.payoutsFallback" : "pcc.fin.payoutsHint")} q={q.error ? [pd] : [q]}>
      <Table testid="payouts" caption={t("pcc.fin.payouts")} head={[t("pcc.col.reference"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.account"), t("pcc.col.when")]}
        rows={list.map((r) => [<Mono key="i">{s(r.id)}</Mono>, money(n(r.amountMinor), s(r.currency ?? "EGP"), i18n.language), <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${s(r.status)}`, { defaultValue: s(r.status) })}</Chip>, <Mono key="a">{s(r.providerAccountId)}</Mono>, when(r.createdAt as string, i18n.language)])} />
      <p className="text-xs text-muted-foreground">{t("pcc.fin.payoutsNote")}</p>
    </Panel>
  );
}

function Reconciliation() {
  const { t, i18n } = useTranslation(); const runs = useReconRuns(); const exc = useReconExceptions();
  return (
    <div className="grid gap-4">
      <Panel id="recon-runs" title={t("pcc.fin.reconRuns")} q={[runs]}>{runs.data && <Table testid="recon-runs" caption={t("pcc.fin.reconRuns")} head={[t("pcc.col.reference"), t("pcc.col.status"), t("pcc.col.mismatches"), t("pcc.col.when")]} rows={runs.data.map((r) => [<Mono key="i">{s(r.id)}</Mono>, <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${s(r.status)}`, { defaultValue: s(r.status) })}</Chip>, num(n(r.mismatches ?? r.mismatchCount)), when(r.createdAt as string, i18n.language)])} />}</Panel>
      <Panel id="recon-exceptions" title={t("pcc.fin.reconExceptions")} hint={t("pcc.fin.reconExceptionsHint")} q={[exc]} pendingApi>{exc.data && <Table testid="recon-exceptions" caption={t("pcc.fin.reconExceptions")} head={[t("pcc.col.reference"), t("pcc.col.kind"), t("pcc.col.amount"), t("pcc.col.when")]} rows={exc.data.map((r) => [<Mono key="i">{s(r.id)}</Mono>, s(r.kind ?? r.code), money(n(r.amountMinor), s(r.currency ?? "EGP"), i18n.language), when(r.createdAt as string, i18n.language)])} />}</Panel>
    </div>
  );
}

/** Operational exceptions: PSP events that failed or were dead-lettered. Replay needs a written reason and is audited by the API. */
function Exceptions() {
  const { t, i18n } = useTranslation(); const [state, setState] = useState("DEAD"); const q = useInbox(state); const act = usePccActions(); const [r, setR] = useState<{ id: string; reason: string } | null>(null);
  return (
    <Panel id="exceptions" title={t("pcc.fin.exceptions")} hint={t("pcc.fin.exceptionsHint")} q={[q]}>
      <div role="group" aria-label={t("pcc.col.status")} className="inline-flex w-fit rounded-lg border p-1">{["DEAD", "FAILED"].map((x) => <button key={x} type="button" aria-pressed={state === x} onClick={() => setState(x)} className={`min-h-9 rounded-md px-3 text-sm ${state === x ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>{t(`pcc.status.${x}`)}</button>)}</div>
      {q.data && <Table testid="exceptions" caption={t("pcc.fin.exceptions")} head={[t("pcc.col.reference"), t("pcc.col.psp"), t("pcc.col.event"), t("pcc.col.failure"), t("pcc.col.when"), ""]}
        rows={q.data.map((x) => [<Mono key="i">{s(x.id)}</Mono>, s(x.psp), <Mono key="e">{s(x.eventId)}</Mono>, <Mono key="f">{s(x.lastError ?? x.error)}</Mono>, when(x.receivedAt as string, i18n.language),
          r && r.id === x.id ? <span key="r" className="flex flex-wrap gap-1"><Input aria-label={t("pcc.fin.replayReason")} placeholder={t("pcc.fin.replayReason")} className="h-9 w-44" value={r.reason} onChange={(e) => setR({ id: r.id, reason: e.target.value })} /><Button size="sm" disabled={r.reason.trim().length < 10 || act.replay.isPending} onClick={() => act.replay.mutate({ id: r.id, reason: r.reason.trim() }, { onSuccess: () => setR(null) })}>{t("pcc.fin.replay")}</Button></span>
            : <Button key="r" size="sm" variant="outline" onClick={() => setR({ id: s(x.id), reason: "" })} data-testid={`replay-${s(x.id)}`}>{t("pcc.fin.replay")}</Button>])} />}
      <StepUpNotice error={act.replay.error} />
    </Panel>
  );
}

function Statements() {
  const { t } = useTranslation(); const q = useStatements();
  return <Panel id="statements" title={t("pcc.fin.statements")} hint={t("pcc.fin.statementsHint")} q={[q]}>{q.data && (Array.isArray(q.data) && q.data.length ? <Table testid="statements" caption={t("pcc.fin.statements")} head={[t("pcc.col.reference"), t("pcc.col.period"), t("pcc.col.status")]} rows={q.data.map((r) => [<Mono key="i">{s(r.partnerRef ?? r.orgRef ?? r.id)}</Mono>, s(r.period ?? r.periodKey), s(r.status)])} /> : <Empty />)}</Panel>;
}
