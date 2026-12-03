import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/auth/AuthProvider";
import { CAPABILITY_LAYERS, useCredentials, useInForce, useMetrics, useRetirement, type ControlPlaneDoc, type Lifecycle, type ProviderAccount } from "@/api/payControl";
import { Button } from "@/components/ui/button";
import { num, when } from "@/components/dash/Dash";
import { actionsFor, grantUsable, lifecycleTone, missingLayers, safeRef, successByAccount, takesNewPayments } from "@/lib/payControl";
import { withLifecycle } from "@/lib/payControl";
import { Chip, Empty, Mono, Panel, ProposeChange, Table, YesNo } from "./shared";

export const useIsSuper = () => (useAuth().user?.roles ?? []).includes("super_admin");

/** Provider management (mandate sections 10, 11, 16, 30): providers, accounts, markets, the eight-layer capability matrix, status, health, credentials by NAME, lifecycle actions as proposals. */
export default function ProvidersPage() {
  const { t } = useTranslation(); const cp = useInForce(); const m = useMetrics();
  const [sel, setSel] = useState<string | null>(null);
  const doc = cp.data?.doc; const deployed = new Set((cp.data?.adapters ?? []).map((a) => (typeof a === "string" ? a : a.adapter)));
  const perf = new Map(successByAccount(m.data?.attemptsLastHour ?? []).map((p) => [p.id, p]));
  const killed = new Set((cp.data?.killSwitches ?? []).map((k) => k.target));
  const account = doc?.providerAccounts.find((a) => a.id === sel) ?? null;
  return (
    <div className="grid gap-4" data-testid="pcc-providers">
      <Panel id="providers" title={t("pcc.prov.providers")} hint={t("pcc.prov.providersHint")} q={[cp]}>
        {doc && <Table testid="providers" caption={t("pcc.prov.providers")} head={[t("pcc.col.name"), t("pcc.col.adapter"), t("pcc.col.deployed"), t("pcc.col.accounts")]}
          rows={doc.providers.map((p) => [<span key="n" className="font-medium">{p.displayName}</span>, <Mono key="a">{p.adapter}@{p.adapterVersion}</Mono>, <YesNo key="d" ok={deployed.has(p.adapter)} label={t("pcc.col.deployed")} />, num(doc.providerAccounts.filter((a) => a.providerId === p.id).length)])} />}
      </Panel>
      <Panel id="accounts" title={t("pcc.prov.accounts")} hint={t("pcc.prov.accountsHint")} q={[cp]}>
        {doc && <Table testid="accounts" caption={t("pcc.prov.accounts")} head={[t("pcc.col.account"), t("pcc.col.env"), t("pcc.col.lifecycle"), t("pcc.col.markets"), t("pcc.col.health"), ""]}
          rows={doc.providerAccounts.map((a) => {
            const p = perf.get(a.id);
            return [<Mono key="i">{a.id}</Mono>, <Chip key="e" tone={a.environment === "LIVE" ? "brand" : "neutral"}>{t(`pcc.env.${a.environment}`)}</Chip>,
              <span key="l" className="flex flex-wrap gap-1"><Chip tone={lifecycleTone(a.lifecycle)}>{t(`pcc.lifecycle.${a.lifecycle}`)}</Chip>{(killed.has(a.id) || killed.has(`provider:${a.providerId}`)) && <Chip tone="danger">{t("pcc.prov.stopped")}</Chip>}</span>,
              <span key="m" dir="ltr">{a.countries.join(", ")} · {a.currencies.join(", ")}</span>,
              p?.rate == null ? t("pcc.noData") : `${num(p.rate)}%`,
              <Button key="o" size="sm" variant={sel === a.id ? "default" : "outline"} onClick={() => setSel(sel === a.id ? null : a.id)} aria-expanded={sel === a.id} data-testid={`open-${a.id}`}>{t("pcc.open")}</Button>];
          })} />}
      </Panel>
      {account && doc && <AccountDetail key={account.id} a={account} doc={doc} />}
    </div>
  );
}

function AccountDetail({ a, doc }: { a: ProviderAccount; doc: ControlPlaneDoc }) {
  const { t, i18n } = useTranslation(); const isSuper = useIsSuper();
  const creds = useCredentials(a.id); const ret = useRetirement(a.id);
  const [change, setChange] = useState<{ title: string; doc: ControlPlaneDoc } | null>(null);
  const ask = (to: Lifecycle, action: string) => setChange({ title: t("pcc.prov.proposeTitle", { action: t(`pcc.actions.${action}`), id: a.id }), doc: withLifecycle(doc, a.id, to) });
  return (
    <div className="grid gap-4 xl:grid-cols-2" data-testid="account-detail">
      <Panel id="capabilities" title={t("pcc.prov.capabilities", { id: a.id })} hint={t("pcc.prov.capabilitiesHint")} className="xl:col-span-2">
        <Table testid="capability-matrix" caption={t("pcc.prov.capabilities", { id: a.id })} head={[t("pcc.col.capability"), t("pcc.col.methods"), ...CAPABILITY_LAYERS.map((l) => t(`pcc.layers.${l}`)), t("pcc.col.usable")]}
          rows={a.capabilities.map((g) => {
            const usable = grantUsable(g, a.environment); const miss = missingLayers(g, a.environment);
            return [<Mono key="c">{g.capability}</Mono>, <span key="m" dir="ltr">{g.methods.join(", ")}</span>, ...CAPABILITY_LAYERS.map((l) => <YesNo key={l} ok={g.layers[l] || (l === "productionApproved" && a.environment !== "LIVE")} label={t(`pcc.layers.${l}`)} />),
              <Chip key="u" tone={usable ? "success" : "warning"} title={miss.join(", ")}>{usable ? t("pcc.prov.usable") : t("pcc.prov.blocked", { count: miss.length })}</Chip>];
          })} />
        <p className="text-xs text-muted-foreground">{t("pcc.prov.eligibilityNote")}</p>
      </Panel>
      <Panel id="credentials" title={t("pcc.prov.credentials")} hint={t("pcc.prov.credentialsHint")}>
        <Table testid="secret-refs" caption={t("pcc.prov.credentials")} head={[t("pcc.col.name"), t("pcc.col.reference"), t("pcc.col.store"), t("pcc.col.state")]}
          rows={Object.entries(a.secretRefs).map(([k, ref]) => { const c = creds.data?.credentials.find((x) => x.name === k); return [<Mono key="k">{k}</Mono>, <Mono key="r">{safeRef(ref)}</Mono>, <Mono key="st">{c?.store ?? "-"}</Mono>,
            c ? <Chip key="s" tone={c.state === "SET" ? "success" : c.state === "EXPIRED" || c.state === "NO_STORE" ? "warning" : "danger"} data-testid={`cred-${k}`}>{t(`pcc.credState.${c.state}`, { defaultValue: c.state })}</Chip> : <span key="s" className="text-xs text-muted-foreground">{creds.isLoading ? t("pcc.loading") : creds.error ? t("pcc.prov.statusUnavailable") : "-"}</span>]; })} />
        <p className="text-xs text-muted-foreground">{t("pcc.prov.neverValues")}{creds.data ? ` ${t("pcc.prov.checkedAt", { at: when(creds.data.checkedAt, i18n.language) })}` : ""}</p>
      </Panel>
      <Panel id="lifecycle" title={t("pcc.prov.lifecycle")} hint={t(takesNewPayments(a.lifecycle) ? "pcc.prov.takesNew" : "pcc.prov.followUpsOnly")} q={[ret]}>
        <p className="text-sm">{t("pcc.col.lifecycle")}: <Chip tone={lifecycleTone(a.lifecycle)} data-testid="lifecycle-now">{t(`pcc.lifecycle.${a.lifecycle}`)}</Chip></p>
        {ret.data && (ret.data.clear ? <p className="text-sm text-success" data-testid="retire-clear">{t("pcc.prov.retireClear")}</p>
          : <ul className="text-sm text-muted-foreground" data-testid="retire-blockers">{Object.entries(ret.data.blockers).filter(([, n]) => n > 0).map(([k, n]) => <li key={k}>{t(`pcc.blockers.${k}`, { defaultValue: k })}: <strong className="kx-label-num">{num(n)}</strong></li>)}</ul>)}
        {isSuper ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("pcc.prov.lifecycle")}>
            {actionsFor(a.lifecycle).map((x) => (
              <Button key={x.action} size="sm" variant={x.action === "retire" || x.action === "disable" ? "destructive" : "outline"} disabled={!x.allowed || (x.action === "retire" && ret.data?.clear === false)} onClick={() => ask(x.to, x.action)} data-testid={`action-${x.action}`}>{t(`pcc.actions.${x.action}`)}</Button>
            ))}
          </div>
        ) : <Empty text={t("pcc.readOnly")} />}
        {change && <ProposeChange title={change.title} doc={change.doc} onClose={() => setChange(null)} />}
      </Panel>
    </div>
  );
}
