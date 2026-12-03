import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useAttempts, useDisputes, useDisputesDue, useInbox, usePayouts, usePccActions, useReconExceptions, useReconRuns, useRefunds, useSettlementFiles, useStatements, useTransaction, useTransactions } from "@/api/payControl";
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
    <div className="grid grid-cols-1 gap-4" data-testid="pcc-operations">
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

/** Cursor paging: a stack of cursors so "previous" works without the API keeping state. */
function usePager() {
  const [stack, setStack] = useState<string[]>([]);
  return { cursor: stack[stack.length - 1] ?? "", reset: () => setStack([]), next: (c: string) => setStack((x) => [...x, c]), prev: () => setStack((x) => x.slice(0, -1)), canPrev: stack.length > 0 };
}
function Pager({ p, next }: { p: ReturnType<typeof usePager>; next?: string | null }) {
  const { t } = useTranslation();
  if (!p.canPrev && !next) return null;
  return <div className="flex gap-2"><Button size="sm" variant="outline" disabled={!p.canPrev} onClick={p.prev}>{t("pcc.prev")}</Button><Button size="sm" variant="outline" disabled={!next} onClick={() => next && p.next(next)} data-testid="page-next">{t("pcc.next")}</Button></div>;
}
const withCursor = (qs: string, cursor: string) => [qs, cursor ? `cursor=${encodeURIComponent(cursor)}` : ""].filter(Boolean).join("&");
const TX_STATES = ["CREATED", "PROCESSING", "AUTHORIZED", "CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED", "VOIDED", "FAILED", "UNKNOWN"];

function Transactions() {
  const { t, i18n } = useTranslation(); const [f, setF] = useState({ q: "", status: "" }); const [qs, setQs] = useState(""); const [open, setOpen] = useState<string | null>(null); const pg = usePager();
  const q = useTransactions(withCursor(qs, pg.cursor)); const one = useTransaction(open); const d = one.data; const cur = d?.payment.currency ?? "EGP";
  return (
    <div className="grid grid-cols-1 gap-4">
      <Panel id="transactions" title={t("pcc.fin.transactions")} hint={t("pcc.fin.transactionsHint")} q={[q]} pendingApi>
        <form role="search" className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); pg.reset(); setQs(new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString()); }}>
          <div><Label htmlFor="tx-q">{t("pcc.fin.search")}</Label><Input id="tx-q" dir="ltr" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="pay_… / bk_… / psp ref" /></div>
          <div><Label htmlFor="tx-st">{t("pcc.col.status")}</Label><select id="tx-st" className="h-10 rounded-md border bg-background px-2 text-sm" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">{t("pcc.all")}</option>{TX_STATES.map((x) => <option key={x} value={x}>{t(`pcc.status.${x}`)}</option>)}</select></div>
          <Button type="submit" variant="outline" data-testid="tx-search">{t("pcc.filter")}</Button>
        </form>
        <p className="text-xs text-muted-foreground">{t("pcc.fin.exactSearch")}</p>
        {q.data && <Table testid="tx" caption={t("pcc.fin.transactions")} head={[t("pcc.col.payment"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.account"), t("pcc.col.method"), t("pcc.col.country"), t("pcc.col.when"), ""]}
          rows={q.data.items.map((r) => [<Mono key="i">{r.id}</Mono>, money(r.amountMinor, r.currency, i18n.language), <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${r.status}`, { defaultValue: r.status })}</Chip>, <Mono key="a">{r.providerAccountId ?? "-"}</Mono>, r.method ? t(`pcc.method.${r.method}`, { defaultValue: r.method }) : "-", <Mono key="c">{r.country ?? "-"}</Mono>, when(r.createdAt, i18n.language),
            <Button key="o" size="sm" variant="outline" onClick={() => setOpen(r.id)} data-testid={`tx-open-${r.id}`}>{t("pcc.open")}</Button>])} />}
        <Pager p={pg} next={q.data?.nextCursor} />
      </Panel>
      {open && (
        <Panel id="transaction" title={t("pcc.fin.detail", { id: open })} hint={t("pcc.fin.detailHint")} q={[one]} actions={<Button size="sm" variant="ghost" onClick={() => setOpen(null)}>{t("pcc.close")}</Button>}>
          {d && (
            <div className="grid grid-cols-1 gap-4 text-sm" data-testid="tx-detail">
              <dl className="grid gap-2 sm:grid-cols-4">
                {([["status", <Chip key="s" tone={stTone(d.payment.status)}>{t(`pcc.status.${d.payment.status}`, { defaultValue: d.payment.status })}</Chip>], ["amount", money(d.payment.amountMinor, cur, i18n.language)], ["refunded", money(d.payment.refundedMinor ?? 0, cur, i18n.language)], ["account", <Mono key="a">{d.payment.providerAccountId ?? "-"}</Mono>], ["merchant", <Mono key="m">{d.payment.merchantId ?? "-"}</Mono>], ["method", d.payment.method ? t(`pcc.method.${d.payment.method}`, { defaultValue: d.payment.method }) : "-"], ["card", d.payment.cardLast4 ? `${d.payment.cardBrand ?? ""} •••• ${d.payment.cardLast4}` : "-"], ["version", d.payment.configVersion != null ? `v${d.payment.configVersion}` : "-"]] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{t(`pcc.col.${k}`)}</dt><dd dir="auto">{v}</dd></div>)}
              </dl>
              <div><h3 className="mb-1 font-semibold">{t("pcc.fin.part.attempts")}</h3>
                <Table testid="tx-attempts" caption={t("pcc.fin.part.attempts")} head={["#", t("pcc.col.operation"), t("pcc.col.account"), t("pcc.col.status"), t("pcc.col.failure"), t("pcc.col.resolvedBy"), t("pcc.col.when")]}
                  rows={d.attempts.map((a) => [a.seq, a.operation, <Mono key="a">{a.providerAccountId}</Mono>, <Chip key="s" tone={stTone(a.state)}>{t(`pcc.status.${a.state}`, { defaultValue: a.state })}</Chip>, <Mono key="f">{a.failureClass ?? "-"}</Mono>, a.resolvedBy ?? "-", when(a.startedAt, i18n.language)])} /></div>
              <div><h3 className="mb-1 font-semibold">{t("pcc.fin.part.decisions")}</h3>
                <Table testid="tx-decisions" caption={t("pcc.fin.part.decisions")} head={[t("pcc.col.strategy"), t("pcc.col.chosen"), t("pcc.col.reasons"), t("pcc.col.version")]}
                  rows={d.decisions.map((x) => [t(`pcc.strategy.${x.strategy}`, { defaultValue: x.strategy }), <Mono key="c">{x.chosen ?? "-"}</Mono>, <span key="r" dir="ltr" className="text-xs">{x.candidates.filter((c) => !c.eligible).map((c) => `${c.providerAccountId}: ${c.reasons.join(", ")}`).join("; ") || "-"}</span>, `v${x.configVersion}`])} /></div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div><h3 className="mb-1 font-semibold">{t("pcc.fin.part.refunds")}</h3><Table testid="tx-refunds" caption={t("pcc.fin.part.refunds")} head={[t("pcc.col.reference"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.when")]} rows={d.refunds.map((r) => [<Mono key="i">{r.id}</Mono>, money(r.amountMinor, cur, i18n.language), <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${r.status}`, { defaultValue: r.status })}</Chip>, when(r.createdAt, i18n.language)])} /></div>
                <div><h3 className="mb-1 font-semibold">{t("pcc.fin.part.disputes")}</h3><Table testid="tx-disputes" caption={t("pcc.fin.part.disputes")} head={[t("pcc.col.reference"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.evidenceDue")]} rows={d.disputes.map((x) => [<Mono key="i">{x.id}</Mono>, money(x.amountMinor, cur, i18n.language), <Chip key="s" tone={stTone(x.state)}>{t(`pcc.status.${x.state}`, { defaultValue: x.state })}</Chip>, when(x.evidenceDueAt ?? null, i18n.language)])} /></div>
              </div>
              <div><h3 className="mb-1 font-semibold">{t("pcc.fin.part.ledger")}</h3>
                {d.ledger.length ? <ul className="grid gap-2" data-testid="tx-ledger">{d.ledger.map((l) => (
                  <li key={l.id} className="rounded-lg border p-2"><p className="flex flex-wrap gap-2 text-xs"><Mono>{l.id}</Mono><span>{l.kind}</span><Mono>{l.key}</Mono><span className="text-muted-foreground">{when(l.createdAt, i18n.language)}</span></p>
                    <Table caption={t("pcc.fin.part.ledger")} head={[t("pcc.col.ledgerAccount"), t("pcc.col.debit"), t("pcc.col.credit")]} rows={l.postings.map((x) => [<Mono key="a">{x.account}</Mono>, x.debitMinor ? money(x.debitMinor, x.currency, i18n.language) : "", x.creditMinor ? money(x.creditMinor, x.currency, i18n.language) : ""])} /></li>))}</ul> : <Empty />}
              </div>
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
  const { t, i18n } = useTranslation(); const [status, setStatus] = useState(""); const pg = usePager(); const q = useRefunds(withCursor(status ? `status=${status}` : "", pg.cursor));
  return (
    <Panel id="refunds" title={t("pcc.fin.refunds")} hint={t("pcc.fin.refundsHint")} q={[q]} pendingApi>
      <div className="max-w-xs"><Label htmlFor="rf-st">{t("pcc.col.status")}</Label><select id="rf-st" className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={status} onChange={(e) => { pg.reset(); setStatus(e.target.value); }}><option value="">{t("pcc.all")}</option>{["REQUESTED", "SUCCEEDED", "FAILED"].map((x) => <option key={x} value={x}>{t(`pcc.status.${x}`)}</option>)}</select></div>
      {q.data && <Table testid="refunds" caption={t("pcc.fin.refunds")} head={[t("pcc.col.reference"), t("pcc.col.payment"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.account"), t("pcc.col.failure"), t("pcc.col.when")]}
        rows={q.data.items.map((r) => [<Mono key="i">{s(r.id)}</Mono>, <Mono key="p">{s(r.paymentId)}</Mono>, money(n(r.amountMinor), s(r.currency ?? "EGP"), i18n.language), <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${s(r.status)}`, { defaultValue: s(r.status) })}</Chip>, <Mono key="a">{s(r.providerAccountId)}</Mono>, <Mono key="f">{s(r.failureCode)}</Mono>, when(r.createdAt as string, i18n.language)])} />}
      <Pager p={pg} next={q.data?.nextCursor} />
    </Panel>
  );
}

function Disputes() {
  const { t, i18n } = useTranslation(); const q = useDisputes(); const due = useDisputesDue();
  const rows = (d: Row[]) => d.map((r) => [<Mono key="i">{s(r.pspDisputeRef ?? r.id)}</Mono>, <Mono key="p">{s(r.paymentId)}</Mono>, money(n(r.amountMinor), s(r.currency), i18n.language), <Chip key="s" tone={stTone(r.state)}>{t(`pcc.status.${s(r.state)}`, { defaultValue: s(r.state) })}</Chip>, <Mono key="r">{s(r.reasonCode)}</Mono>, when(r.evidenceDueAt as string, i18n.language)]);
  const head = [t("pcc.col.reference"), t("pcc.col.payment"), t("pcc.col.amount"), t("pcc.col.status"), t("pcc.col.reason"), t("pcc.col.evidenceDue")];
  return (
    <div className="grid grid-cols-1 gap-4">
      <Panel id="disputes-due" title={t("pcc.fin.disputesDue")} hint={t("pcc.fin.disputesDueHint")} q={[due]}>{due.data && <Table testid="disputes-due" caption={t("pcc.fin.disputesDue")} head={head} rows={rows(due.data)} />}</Panel>
      <Panel id="disputes" title={t("pcc.fin.disputes")} q={[q]}>{q.data && <Table testid="disputes" caption={t("pcc.fin.disputes")} head={head} rows={rows(q.data)} />}</Panel>
    </div>
  );
}

function Settlements() {
  const { t, i18n } = useTranslation(); const q = useSettlementFiles();
  return <Panel id="settlements" title={t("pcc.fin.settlements")} hint={t("pcc.fin.settlementsHint")} q={[q]}>{q.data && <Table testid="settlements" caption={t("pcc.fin.settlements")} head={[t("pcc.col.reference"), t("pcc.col.psp"), t("pcc.col.lines"), t("pcc.col.mode"), t("pcc.col.when")]} rows={q.data.map((r) => [<Mono key="i">{s(r.filename ?? r.id)}</Mono>, s(r.psp), num(n(r.lineCount ?? r.lines)), <Chip key="s" tone={r.mode === "live" ? "brand" : "neutral"}>{r.mode ? t(`pcc.env.${s(r.mode).toUpperCase()}`, { defaultValue: s(r.mode) }) : s(r.status)}</Chip>, when((r.importedAt ?? r.createdAt) as string, i18n.language)])} />}</Panel>;
}

function Payouts() {
  const { t, i18n } = useTranslation(); const [status, setStatus] = useState(""); const pg = usePager(); const q = usePayouts(withCursor(status ? `status=${status}` : "", pg.cursor));
  return (
    <Panel id="payouts" title={t("pcc.fin.payouts")} hint={t("pcc.fin.payoutsHint")} q={[q]} pendingApi>
      <div className="max-w-xs"><Label htmlFor="po-st">{t("pcc.col.status")}</Label><select id="po-st" className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={status} onChange={(e) => { pg.reset(); setStatus(e.target.value); }}><option value="">{t("pcc.all")}</option>{["REQUESTED", "APPROVED", "SUBMITTED", "PROCESSING", "PAID", "CONFIRMED", "RECONCILED", "RETURNED", "FAILED"].map((x) => <option key={x} value={x}>{t(`pcc.status.${x}`)}</option>)}</select></div>
      {q.data && <Table testid="payouts" caption={t("pcc.fin.payouts")} head={[t("pcc.col.reference"), t("pcc.col.period"), t("pcc.col.amount"), t("pcc.col.commission"), t("pcc.col.status"), t("pcc.col.beneficiary"), t("pcc.col.when")]}
        rows={q.data.items.map((r) => [<Mono key="i">{s(r.payoutRef ?? r.id)}</Mono>, <Mono key="p">{s(r.periodKey)}</Mono>, money(n(r.amountMinor), s(r.currency ?? "EGP"), i18n.language), money(n(r.commissionDeductedMinor), s(r.currency ?? "EGP"), i18n.language), <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${s(r.status)}`, { defaultValue: s(r.status) })}</Chip>, <Mono key="b">{s(r.beneficiaryRef)}</Mono>, when(r.createdAt as string, i18n.language)])} />}
      <Pager p={pg} next={q.data?.nextCursor} />
      <p className="text-xs text-muted-foreground">{t("pcc.fin.payoutsNote")}</p>
    </Panel>
  );
}

function Reconciliation() {
  const { t, i18n } = useTranslation(); const runs = useReconRuns(); const exc = useReconExceptions();
  return (
    <div className="grid grid-cols-1 gap-4">
      <Panel id="recon-runs" title={t("pcc.fin.reconRuns")} q={[runs]}>{runs.data && <Table testid="recon-runs" caption={t("pcc.fin.reconRuns")} head={[t("pcc.col.reference"), t("pcc.col.status"), t("pcc.col.mismatches"), t("pcc.col.when")]} rows={runs.data.map((r) => [<Mono key="i">{s(r.id)}</Mono>, <Chip key="s" tone={stTone(r.status)}>{t(`pcc.status.${s(r.status)}`, { defaultValue: s(r.status) })}</Chip>, num(n(r.mismatches ?? r.mismatchCount)), when(r.createdAt as string, i18n.language)])} />}</Panel>
      <Panel id="recon-exceptions" title={t("pcc.fin.reconExceptions")} hint={t("pcc.fin.reconExceptionsHint")} q={[exc]} pendingApi>{exc.data && <Table testid="recon-exceptions" caption={t("pcc.fin.reconExceptions")} head={[t("pcc.col.reference"), t("pcc.col.kind"), t("pcc.col.psp"), t("pcc.col.run"), t("pcc.col.when")]} rows={exc.data.items.map((r) => [<Mono key="i">{r.ref}</Mono>, t(`pcc.discrepancy.${r.type}`, { defaultValue: r.type }), s(r.psp), <Mono key="r">{r.runId}</Mono>, when(r.at, i18n.language)])} />}</Panel>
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
