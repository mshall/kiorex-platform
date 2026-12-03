import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import { rawApi } from "@/api/client";
import { ApiError } from "@/api/errors";
import { useDecisions, useInForce, useMetrics, type ControlPlaneDoc, type Decision, type MethodFamily, type PaymentContext, type RoutingRule } from "@/api/payControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { num, when } from "@/components/dash/Dash";
import { lifecycleTone, money, move, successByAccount, toMinor, withRuleOrder } from "@/lib/payControl";
import { Chip, Empty, Mono, Panel, ProposeChange, Table } from "./shared";
import { useIsSuper } from "./ProvidersPage";

const METHODS: MethodFamily[] = ["card", "wallet", "cash_reference", "bank_transfer", "qr", "bnpl", "pos"];
const selectCls = "h-10 w-full rounded-md border bg-background px-2 text-sm";
interface Simulation { decisions: Array<Pick<Decision, "chosen" | "ordered" | "candidates" | "strategy" | "ruleId"> & { rejection?: string | null }> }

/** Routing management (mandate sections 14, 30): policy, rules with priority, weights, canary, cost and health per account; simulation; decision history with every candidate and why it was refused. */
export default function RoutingPage() {
  const { t, i18n } = useTranslation(); const cp = useInForce(); const m = useMetrics(); const isSuper = useIsSuper();
  const doc = cp.data?.doc; const perf = new Map(successByAccount(m.data?.attemptsLastHour ?? []).map((p) => [p.id, p]));
  const [edit, setEdit] = useState<{ rule: RoutingRule; order: string[] } | null>(null);
  const [change, setChange] = useState<{ title: string; doc: ControlPlaneDoc } | null>(null);
  const acct = (id: string) => doc?.providerAccounts.find((a) => a.id === id);
  const cost = (id: string) => { const c = acct(id)?.cost; if (!c) return t("pcc.rt.costUnknown"); return [c.fixedMinor == null ? null : money(c.fixedMinor, acct(id)?.currencies[0] ?? "EGP", i18n.language), c.percentBps == null ? null : `${num(c.percentBps / 100)}%`].filter(Boolean).join(" + ") || t("pcc.rt.costUnknown"); };
  return (
    <div className="grid gap-4" data-testid="pcc-routing">
      <Panel id="policy" title={t("pcc.rt.policy")} hint={t("pcc.rt.policyHint")} q={[cp]}>
        {doc && (
          <>
            <dl className="grid gap-2 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-muted-foreground">{t("pcc.rt.label")}</dt><dd><Mono>{doc.routing.label}</Mono></dd></div>
              <div><dt className="text-xs text-muted-foreground">{t("pcc.rt.default")}</dt><dd>{t(`pcc.strategy.${doc.routing.defaultStrategy}`, { defaultValue: doc.routing.defaultStrategy })}</dd></div>
              <div><dt className="text-xs text-muted-foreground">{t("pcc.rt.shadow")}</dt><dd>{doc.routing.shadowStrategy ? t(`pcc.strategy.${doc.routing.shadowStrategy}`) : "-"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">{t("pcc.rt.minSamples")}</dt><dd className="kx-label-num">{num(doc.routing.minSuccessSamples ?? null)}</dd></div>
            </dl>
            <Table testid="rules" caption={t("pcc.rt.rules")} head={[t("pcc.col.rule"), t("pcc.col.match"), t("pcc.col.strategy"), t("pcc.col.order"), t("pcc.col.canary"), ""]}
              rows={doc.routing.rules.map((r) => [<Mono key="i">{r.id}</Mono>, <span key="m" dir="ltr" className="text-xs">{Object.entries(r.match).map(([k, v]) => `${k}=${v}`).join(" · ") || "*"}</span>,
                t(`pcc.strategy.${r.strategy ?? doc.routing.defaultStrategy}`, { defaultValue: r.strategy }),
                <ol key="o" className="text-xs" dir="ltr">{(r.order ?? []).map((id, i) => <li key={id}>{i + 1}. {id}{r.weights?.[id] != null ? ` (${r.weights[id]})` : ""}</li>)}</ol>,
                r.canary ? <span key="c" dir="ltr" className="text-xs">{r.canary.providerAccountId} {r.canary.percent}%</span> : "-",
                isSuper && r.order?.length ? <Button key="e" size="sm" variant="outline" onClick={() => { setChange(null); setEdit({ rule: r, order: [...(r.order ?? [])] }); }} data-testid={`edit-${r.id}`}>{t("pcc.rt.editOrder")}</Button> : ""])} />
            {edit && (
              <section className="grid gap-2 rounded-lg border p-3" aria-label={t("pcc.rt.editing", { id: edit.rule.id })} data-testid="order-editor">
                <h3 className="text-sm font-semibold">{t("pcc.rt.editing", { id: edit.rule.id })}</h3>
                <ol className="grid gap-1">
                  {edit.order.map((id, i) => { const a = acct(id); const p = perf.get(id); return (
                    <li key={id} className="flex flex-wrap items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
                      <span className="kx-label-num w-5">{i + 1}</span><Mono>{id}</Mono>{a && <Chip tone={lifecycleTone(a.lifecycle)}>{t(`pcc.lifecycle.${a.lifecycle}`)}</Chip>}
                      <span className="text-xs text-muted-foreground">{t("pcc.rt.cost")}: {cost(id)} · {t("pcc.col.success")}: {p?.rate == null ? t("pcc.noData") : `${num(p.rate)}%`}</span>
                      <span className="ms-auto flex gap-1">
                        <Button type="button" size="icon" variant="ghost" aria-label={t("pcc.rt.up", { id })} disabled={i === 0} onClick={() => setEdit({ ...edit, order: move(edit.order, i, -1) })}><ArrowUp className="h-4 w-4" /></Button>
                        <Button type="button" size="icon" variant="ghost" aria-label={t("pcc.rt.down", { id })} disabled={i === edit.order.length - 1} onClick={() => setEdit({ ...edit, order: move(edit.order, i, 1) })} data-testid={`down-${id}`}><ArrowDown className="h-4 w-4" /></Button>
                      </span>
                    </li>
                  ); })}
                </ol>
                <div className="flex gap-2">
                  <Button size="sm" disabled={edit.order.join() === (edit.rule.order ?? []).join()} onClick={() => setChange({ title: t("pcc.rt.proposeOrder", { id: edit.rule.id }), doc: withRuleOrder(doc, edit.rule.id, edit.order) })} data-testid="order-propose">{t("pcc.rt.review")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setEdit(null); setChange(null); }}>{t("pcc.close")}</Button>
                </div>
                {change && <ProposeChange title={change.title} doc={change.doc} onClose={() => setChange(null)} />}
              </section>
            )}
          </>
        )}
      </Panel>
      <SimulatePanel />
      <DecisionHistory />
    </div>
  );
}

/** "Where would this payment go, and why were the others refused?" Read-only: the API evaluates the configuration in force with the same pure router; nothing is sent. */
function SimulatePanel() {
  const { t } = useTranslation(); const cp = useInForce(); const doc = cp.data?.doc;
  const [f, setF] = useState({ country: "", currency: "", amount: "100.00", method: "card" as MethodFamily, product: "clinic", merchantId: "", environment: "SIMULATED" as PaymentContext["environment"] });
  const sim = useMutation({ mutationFn: (ctx: PaymentContext) => rawApi<Simulation>("POST", "/admin/payments/control-plane/simulate", { contexts: [ctx] }) });
  const country = f.country || doc?.countryProfiles[0]?.country || ""; const profile = doc?.countryProfiles.find((c) => c.country === country); const currency = f.currency || profile?.defaultCurrency || "";
  const go = (e: FormEvent) => { e.preventDefault(); sim.mutate({ product: f.product, tenantRef: "simulation", merchantId: f.merchantId || undefined, country, currency, amountMinor: toMinor(f.amount, currency), method: f.method, environment: f.environment, bucketKey: `sim_${Date.now()}` }); };
  const d = sim.data?.decisions?.[0];
  const status = sim.error instanceof ApiError ? sim.error.status : 0;
  return (
    <Panel id="simulate" title={t("pcc.rt.simulate")} hint={t("pcc.rt.simulateHint")} q={[cp]}>
      <form onSubmit={go} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7" data-testid="sim-form">
        <div><Label htmlFor="sim-country">{t("pcc.col.country")}</Label><select id="sim-country" className={selectCls} value={country} onChange={(e) => setF({ ...f, country: e.target.value, currency: "" })}>{doc?.countryProfiles.map((c) => <option key={c.country} value={c.country}>{c.country}</option>)}</select></div>
        <div><Label htmlFor="sim-cur">{t("pcc.col.currency")}</Label><select id="sim-cur" className={selectCls} value={currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{(profile?.currencies ?? []).map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><Label htmlFor="sim-amount">{t("pcc.col.amount")}</Label><Input id="sim-amount" inputMode="decimal" dir="ltr" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
        <div><Label htmlFor="sim-method">{t("pcc.col.method")}</Label><select id="sim-method" className={selectCls} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as MethodFamily })}>{METHODS.map((x) => <option key={x} value={x}>{t(`pcc.method.${x}`)}</option>)}</select></div>
        <div><Label htmlFor="sim-product">{t("pcc.col.product")}</Label><Input id="sim-product" dir="ltr" value={f.product} onChange={(e) => setF({ ...f, product: e.target.value })} /></div>
        <div><Label htmlFor="sim-env">{t("pcc.col.env")}</Label><select id="sim-env" className={selectCls} value={f.environment} onChange={(e) => setF({ ...f, environment: e.target.value as PaymentContext["environment"] })}>{(["SIMULATED", "SANDBOX", "LIVE"] as const).map((x) => <option key={x} value={x}>{t(`pcc.env.${x}`)}</option>)}</select></div>
        <div className="flex items-end"><Button type="submit" className="w-full" disabled={!country || !Number.isFinite(toMinor(f.amount, currency)) || sim.isPending} data-testid="sim-go">{t("pcc.rt.run")}</Button></div>
      </form>
      {status === 404 && <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground" data-testid="panel-simulate-pending-api">{t("pcc.pendingApi")}</p>}
      {sim.error && status !== 404 ? <p role="alert" className="text-sm text-destructive">{t("pcc.failed")}</p> : null}
      {d && <DecisionView d={d} />}
    </Panel>
  );
}

function DecisionView({ d }: { d: Pick<Decision, "chosen" | "ordered" | "candidates" | "strategy" | "ruleId"> & { rejection?: string | null } }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-2" data-testid="decision-view">
      <p className="text-sm">{d.chosen ? <>{t("pcc.rt.chosen")}: <Chip tone="success" data-testid="sim-chosen">{d.chosen}</Chip></> : <Chip tone="danger" data-testid="sim-none">{t("pcc.rt.noEligible")}</Chip>} <span className="text-xs text-muted-foreground">{t(`pcc.strategy.${d.strategy}`, { defaultValue: d.strategy })}{d.ruleId ? ` · ${d.ruleId}` : ""}</span></p>
      <Table testid="candidates" caption={t("pcc.rt.candidates")} head={[t("pcc.col.account"), t("pcc.col.eligible"), t("pcc.col.reasons")]}
        rows={d.candidates.map((c) => [<Mono key="a">{c.providerAccountId}</Mono>, <Chip key="e" tone={c.eligible ? "success" : "danger"}>{t(c.eligible ? "pcc.yes" : "pcc.no")}</Chip>, <span key="r" dir="ltr" className="text-xs">{c.reasons.join("; ") || "-"}</span>])} />
    </div>
  );
}

function DecisionHistory() {
  const { t, i18n } = useTranslation(); const [pid, setPid] = useState(""); const [applied, setApplied] = useState("");
  const q = useDecisions(applied || undefined); const [open, setOpen] = useState<string | null>(null);
  const row = q.data?.find((d) => d.id === open);
  return (
    <Panel id="decisions" title={t("pcc.rt.history")} hint={t("pcc.rt.historyHint")} q={[q]}>
      <form className="flex flex-wrap items-end gap-2" role="search" onSubmit={(e) => { e.preventDefault(); setApplied(pid.trim()); }}>
        <div><Label htmlFor="dec-pid">{t("pcc.col.payment")}</Label><Input id="dec-pid" dir="ltr" value={pid} onChange={(e) => setPid(e.target.value)} placeholder="pay_…" /></div>
        <Button type="submit" variant="outline">{t("pcc.filter")}</Button>
      </form>
      {q.data && (q.data.length ? <Table testid="decisions" caption={t("pcc.rt.history")} head={[t("pcc.col.when"), t("pcc.col.payment"), t("pcc.col.mode"), t("pcc.col.strategy"), t("pcc.col.chosen"), t("pcc.col.version"), ""]}
        rows={q.data.map((d) => [<span key="w" className="kx-label-num text-xs">{when(d.createdAt, i18n.language)}</span>, <Mono key="p">{d.paymentId ?? "-"}</Mono>, t(`pcc.mode.${d.mode}`, { defaultValue: d.mode }), t(`pcc.strategy.${d.strategy}`, { defaultValue: d.strategy }),
          d.chosen ? <Mono key="c">{d.chosen}</Mono> : <Chip key="c" tone="danger">{t("pcc.rt.noEligible")}</Chip>, <span key="v" className="kx-label-num">v{d.configVersion}</span>,
          <Button key="o" size="sm" variant="outline" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>{t("pcc.rt.why")}</Button>])} /> : <Empty />)}
      {row && <DecisionView d={row} />}
    </Panel>
  );
}
