import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useInForce, type ControlPlaneDoc } from "@/api/payControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withMerchantLink } from "@/lib/payControl";
import { Chip, Empty, Mono, Panel, ProposeChange, Table } from "./shared";
import { useIsSuper } from "./ProvidersPage";

const tone = (s: string) => (s === "ACTIVE" || s === "APPROVED" ? "success" : s === "SUSPENDED" || s === "REJECTED" || s === "CLOSED" ? "danger" : "warning") as "success" | "danger" | "warning";

/** Merchant management (mandate sections 17, 18, 30): merchant, operating model, KYB by reference only, linked provider accounts and their status. Suspending a link is a proposal. */
export default function MerchantsPage() {
  const { t } = useTranslation(); const cp = useInForce(); const isSuper = useIsSuper();
  const [filter, setFilter] = useState(""); const [sel, setSel] = useState<string | null>(null);
  const [change, setChange] = useState<{ title: string; doc: ControlPlaneDoc } | null>(null);
  const doc = cp.data?.doc;
  const list = useMemo(() => (doc?.merchants ?? []).filter((m) => !filter || `${m.id} ${m.tenantRef} ${m.product} ${m.country}`.toLowerCase().includes(filter.toLowerCase())), [doc, filter]);
  const m = doc?.merchants.find((x) => x.id === sel);
  return (
    <div className="grid gap-4" data-testid="pcc-merchants">
      <Panel id="merchants" title={t("pcc.mer.title")} hint={t("pcc.mer.hint")} q={[cp]}>
        <div className="max-w-sm"><Label htmlFor="mer-filter">{t("pcc.mer.filter")}</Label><Input id="mer-filter" dir="ltr" value={filter} onChange={(e) => setFilter(e.target.value)} data-testid="mer-filter" /></div>
        {doc && <Table testid="merchants" caption={t("pcc.mer.title")} head={[t("pcc.col.merchant"), t("pcc.col.product"), t("pcc.col.country"), t("pcc.col.model"), t("pcc.col.status"), t("pcc.col.kyb"), ""]}
          rows={list.map((x) => [<Mono key="i">{x.id}</Mono>, x.product, <Mono key="c">{x.country}</Mono>, t(`pcc.model.${x.operatingModel}`, { defaultValue: x.operatingModel }),
            <Chip key="s" tone={tone(x.status)}>{t(`pcc.status.${x.status}`, { defaultValue: x.status })}</Chip>, <Chip key="k" tone={tone(x.kybStatus)}>{t(`pcc.kyb.${x.kybStatus}`, { defaultValue: x.kybStatus })}</Chip>,
            <Button key="o" size="sm" variant={sel === x.id ? "default" : "outline"} aria-expanded={sel === x.id} onClick={() => { setSel(sel === x.id ? null : x.id); setChange(null); }} data-testid={`open-${x.id}`}>{t("pcc.open")}</Button>])} />}
      </Panel>
      {m && doc && (
        <Panel id="merchant-detail" title={t("pcc.mer.detail", { id: m.id })} hint={t("pcc.mer.detailHint")}>
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-muted-foreground">{t("pcc.col.tenant")}</dt><dd><Mono>{m.tenantRef}</Mono></dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("pcc.col.risk")}</dt><dd>{m.riskClass ? t(`pcc.risk.${m.riskClass}`) : "-"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{t("pcc.col.restrictions")}</dt><dd>{m.onboarding?.restrictions?.join(", ") || "-"}</dd></div>
          </dl>
          <Table testid="merchant-links" caption={t("pcc.mer.links")} head={[t("pcc.col.account"), t("pcc.col.methods"), t("pcc.col.onboarding"), t("pcc.col.status"), ""]}
            rows={m.accounts.map((l) => {
              const ob = m.onboarding?.providerOnboarding?.find((o) => o.providerAccountId === l.providerAccountId);
              const to = l.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
              return [<Mono key="a">{l.providerAccountId}</Mono>, <span key="m" dir="ltr">{l.methods?.join(", ") ?? t("pcc.mer.allMethods")}</span>, ob ? t(`pcc.kyb.${ob.state}`, { defaultValue: ob.state }) : "-",
                <Chip key="s" tone={tone(l.status)}>{t(`pcc.status.${l.status}`)}</Chip>,
                isSuper ? <Button key="b" size="sm" variant={to === "SUSPENDED" ? "destructive" : "outline"} data-testid={`link-${l.providerAccountId}`}
                  onClick={() => setChange({ title: t(to === "SUSPENDED" ? "pcc.mer.suspendLink" : "pcc.mer.resumeLink", { id: l.providerAccountId }), doc: withMerchantLink(doc, m.id, l.providerAccountId, to) })}>{t(to === "SUSPENDED" ? "pcc.mer.suspend" : "pcc.mer.resume")}</Button> : ""];
            })} />
          {!isSuper && <Empty text={t("pcc.readOnly")} />}
          {change && <ProposeChange title={change.title} doc={change.doc} onClose={() => setChange(null)} />}
        </Panel>
      )}
    </div>
  );
}
