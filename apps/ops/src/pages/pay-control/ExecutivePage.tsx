import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useInForce, useMetrics, usePaymentsDashboard, useSummary } from "@/api/payControl";
import { Figures, num } from "@/components/dash/Dash";
import { money, successByAccount } from "@/lib/payControl";
import { Chip, Empty, Mono, Panel, Table } from "./shared";

const pct = (r: number | null | undefined) => (r == null ? null : Math.round(r * 1000) / 10); // the API sends a fraction (0..1)

/** Executive dashboard (mandate section 30): aggregates only, never a payer. Live figures from the metrics snapshot and the payments dashboard; the window totals wait for WS2's summary API. */
export default function ExecutivePage() {
  const { t, i18n } = useTranslation(); const [days, setDays] = useState(7);
  const sum = useSummary(days); const m = useMetrics(); const pd = usePaymentsDashboard(); const cp = useInForce();
  const s = sum.data;
  const perf = successByAccount(m.data?.attemptsLastHour ?? []);
  const imbalance = Object.entries(m.data?.ledgerImbalanceMinor ?? {}).filter(([, v]) => v !== 0);
  const doc = cp.data?.doc;
  const byLifecycle = (doc?.providerAccounts ?? []).reduce<Record<string, number>>((a, x) => ({ ...a, [x.lifecycle]: (a[x.lifecycle] ?? 0) + 1 }), {});
  const dist = (rows: Array<{ key: string; total: number; failed: number; successRate: number | null }>, id: string) => (
    <div><h3 className="mb-2 text-sm font-semibold">{t(`pcc.exec.${id}`)}</h3>
      <Table testid={`dist-${id}`} caption={t(`pcc.exec.${id}`)} head={[t("pcc.col.name"), t("pcc.col.count"), t("pcc.col.failed"), t("pcc.col.success")]}
        rows={rows.map((r) => [<Mono key="k">{r.key}</Mono>, num(r.total), num(r.failed), pct(r.successRate) == null ? t("pcc.noData") : `${num(pct(r.successRate))}%`])} /></div>
  );
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" data-testid="pcc-overview">
      <Panel id="window" title={t("pcc.exec.window")} hint={t("pcc.exec.windowHint")} q={[sum]} pendingApi className="xl:col-span-2"
        actions={<div role="group" aria-label={t("pcc.exec.period")} className="inline-flex rounded-lg border p-1">{[7, 30].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`min-h-9 rounded-md px-3 text-sm ${days === d ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>{t("pcc.exec.days", { count: d })}</button>)}</div>}>
        {s && (
          <div className="grid grid-cols-1 gap-4">
            <Figures items={[
              ...s.volume.map((v) => ({ label: t("pcc.exec.volume", { currency: v.currency }), value: money(v.capturedMinor, v.currency, i18n.language), testid: `fig-volume-${v.currency}` })),
              ...s.volume.map((v) => ({ label: t("pcc.exec.intents", { currency: v.currency }), value: num(v.intents) })),
              ...s.commissions.map((c) => ({ label: t("pcc.exec.commissions", { currency: c.currency }), value: money(c.netMinor, c.currency, i18n.language) })),
              { label: t("pcc.exec.reconExceptions"), value: s.reconciliation ? num(s.reconciliation.openExceptions) : t("pcc.noData"), tone: s.reconciliation?.openExceptions ? ("danger" as const) : undefined, testid: "fig-recon-exceptions" },
            ]} />
            <div><h3 className="mb-2 text-sm font-semibold">{t("pcc.exec.byStatus")}</h3>
              <Figures items={Object.entries(s.intentsByStatus).map(([k, v]) => ({ label: t(`pcc.status.${k}`, { defaultValue: k }), value: num(v), tone: k === "UNKNOWN" || k === "FAILED" ? ("warn" as const) : undefined }))} /></div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {dist(s.byProviderAccount.map((r) => ({ ...r, key: r.providerAccountId })), "byProvider")}
              {dist(s.byMethod.map((r) => ({ ...r, key: r.method })), "byMethod")}
              {dist(s.byCountry.map((r) => ({ ...r, key: r.country })), "byCountry")}
              {dist(s.byMerchant.map((r) => ({ ...r, key: r.merchantId })), "byMerchant")}
            </div>
            <div className="grid grid-cols-1 gap-4">
              {(["refunds", "disputes", "payouts"] as const).map((k) => (
                <div key={k}><h3 className="mb-2 text-sm font-semibold">{t(`pcc.exec.${k}`)}</h3>
                  <Table testid={`sum-${k}`} caption={t(`pcc.exec.${k}`)} head={[t("pcc.col.status"), t("pcc.col.count"), t("pcc.col.amount")]}
                    rows={(s[k] as Array<{ status?: string; state?: string; count: number; amountMinor: number }>).map((r) => { const st = r.status ?? r.state ?? ""; return [t(`pcc.status.${st}`, { defaultValue: st }), num(r.count), s.volume.length === 1 ? money(r.amountMinor, s.volume[0]!.currency, i18n.language) : t("pcc.exec.mixedCurrency")]; })} /></div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      <Panel id="health" title={t("pcc.exec.health")} hint={t("pcc.exec.healthHint")} q={[m]}>
        {m.data && (
          <Figures items={[
            { label: t("pcc.exec.unknown"), value: num(m.data.unknownAttempts), tone: m.data.unknownAttempts ? "danger" : "ok", testid: "fig-unknown" },
            { label: t("pcc.exec.noRoute"), value: num(m.data.noRouteLastHour), tone: m.data.noRouteLastHour ? "warn" : "ok", testid: "fig-no-route" },
            { label: t("pcc.exec.killSwitches"), value: num(m.data.killSwitchesActive), tone: m.data.killSwitchesActive ? "danger" : "ok" },
            { label: t("pcc.exec.disputesDue"), value: num(m.data.disputesEvidenceDueSoon), tone: m.data.disputesEvidenceDueSoon ? "warn" : undefined },
            { label: t("pcc.exec.refundsStuck"), value: num(m.data.refundsRequestedOver24h), tone: m.data.refundsRequestedOver24h ? "warn" : undefined },
            { label: t("pcc.exec.webhookDead"), value: num((m.data.webhookInbox.DEAD ?? 0) + (m.data.webhookInbox.FAILED ?? 0)), tone: m.data.webhookInbox.DEAD ? "danger" : undefined },
            { label: t("pcc.exec.ledger"), value: imbalance.length ? imbalance.map(([c, v]) => money(v, c, i18n.language)).join(" · ") : t("pcc.exec.balanced"), tone: imbalance.length ? "danger" : "ok", testid: "fig-ledger" },
          ]} />
        )}
      </Panel>

      <Panel id="performance" title={t("pcc.exec.performance")} hint={t("pcc.exec.performanceHint")} q={[m]}>
        {perf.length ? <Table testid="perf" caption={t("pcc.exec.performance")} head={[t("pcc.col.account"), t("pcc.col.attempts"), t("pcc.col.success"), t("pcc.col.unknown")]}
          rows={perf.map((p) => [<Mono key="a">{p.id}</Mono>, num(p.total), p.rate == null ? t("pcc.noData") : `${num(p.rate)}%`, p.unknown ? <Chip key="u" tone="danger">{num(p.unknown)}</Chip> : "0"])} /> : <Empty text={t("pcc.exec.noAttempts")} />}
      </Panel>

      <Panel id="ledger-status" title={t("pcc.exec.statusAll")} hint={t("pcc.exec.statusAllHint")} q={[pd]}>
        {pd.data && (
          <div className="grid grid-cols-1 gap-3">
            <Figures items={pd.data.intents.map((i) => ({ label: t(`pcc.status.${i.status}`, { defaultValue: i.status }), value: num(i._count) }))} />
            <h3 className="text-sm font-semibold">{t("pcc.exec.refundsAndDisputes")}</h3>
            <Figures items={[...pd.data.refunds.map((r) => ({ label: `${t("pcc.exec.refund")} · ${t(`pcc.status.${r.status}`, { defaultValue: r.status })}`, value: num(r._count) })), ...pd.data.disputes.map((d) => ({ label: `${t("pcc.exec.dispute")} · ${t(`pcc.status.${d.state}`, { defaultValue: d.state })}`, value: num(d.count) }))]} />
          </div>
        )}
      </Panel>

      <Panel id="footprint" title={t("pcc.exec.footprint")} hint={t("pcc.exec.footprintHint")} q={[cp]}>
        {doc && (
          <Figures items={[
            { label: t("pcc.exec.providers"), value: num(doc.providers.length) },
            { label: t("pcc.exec.accounts"), value: num(doc.providerAccounts.length) },
            ...Object.entries(byLifecycle).map(([k, v]) => ({ label: t(`pcc.lifecycle.${k}`, { defaultValue: k }), value: num(v), tone: k === "SUSPENDED" || k === "DISABLED" ? ("warn" as const) : undefined })),
            { label: t("pcc.exec.merchants"), value: num(doc.merchants.length) },
            { label: t("pcc.exec.countries"), value: num(doc.countryProfiles.length) },
          ]} />
        )}
      </Panel>
    </div>
  );
}
