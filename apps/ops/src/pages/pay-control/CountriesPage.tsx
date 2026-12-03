import { useTranslation } from "react-i18next";
import { useInForce } from "@/api/payControl";
import { num } from "@/components/dash/Dash";
import { lifecycleTone, takesNewPayments } from "@/lib/payControl";
import { Chip, Mono, Panel, Table, YesNo } from "./shared";

/** Country management (mandate sections 13, 30): each market's payment profile and which provider accounts can serve it. A market is added by a control-plane version (Governance), never here directly. */
export default function CountriesPage() {
  const { t, i18n } = useTranslation(); const cp = useInForce(); const doc = cp.data?.doc;
  const entity = (id?: string) => { const e = doc?.legalEntities.find((x) => x.id === id); return e ? (i18n.language.startsWith("ar") && e.nameAr ? e.nameAr : e.name) : id ?? "-"; };
  return (
    <div className="grid gap-4" data-testid="pcc-countries">
      <Panel id="countries" title={t("pcc.ctry.title")} hint={t("pcc.ctry.hint")} q={[cp]}>
        {doc && <Table testid="countries" caption={t("pcc.ctry.title")} head={[t("pcc.col.country"), t("pcc.col.currencies"), t("pcc.col.methods"), t("pcc.col.entity"), t("pcc.col.refundWindow"), t("pcc.col.localAcquiring"), t("pcc.col.serving")]}
          rows={doc.countryProfiles.map((c) => {
            const serving = doc.providerAccounts.filter((a) => a.countries.includes(c.country) && takesNewPayments(a.lifecycle));
            return [<Mono key="c">{c.country}</Mono>, <span key="cur" dir="ltr">{c.defaultCurrency}{c.currencies.length > 1 ? ` (+${c.currencies.filter((x) => x !== c.defaultCurrency).join(", ")})` : ""}</span>,
              <span key="m" dir="ltr">{c.methods.join(", ")}</span>, entity(c.platformLegalEntityId ?? c.legalEntityIds[0]), t("pcc.ctry.days", { count: c.refundWindowDays }),
              <YesNo key="l" ok={!!c.localAcquiringRequired} label={t("pcc.col.localAcquiring")} />,
              serving.length ? <Chip key="s" tone="success">{num(serving.length)}</Chip> : <Chip key="s" tone="danger">{t("pcc.ctry.noneServing")}</Chip>];
          })} />}
      </Panel>
      <Panel id="coverage" title={t("pcc.ctry.coverage")} hint={t("pcc.ctry.coverageHint")} q={[cp]}>
        {doc && <Table testid="coverage" caption={t("pcc.ctry.coverage")} head={[t("pcc.col.account"), ...doc.countryProfiles.map((c) => c.country)]}
          rows={doc.providerAccounts.map((a) => [<span key="a" className="flex flex-wrap items-center gap-1"><Mono>{a.id}</Mono><Chip tone={lifecycleTone(a.lifecycle)}>{t(`pcc.lifecycle.${a.lifecycle}`)}</Chip></span>, ...doc.countryProfiles.map((c) => <YesNo key={c.country} ok={a.countries.includes(c.country)} label={`${a.id} ${c.country}`} />)])} />}
      </Panel>
    </div>
  );
}
