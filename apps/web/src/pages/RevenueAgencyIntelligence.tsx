import { type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { money, raPath, useRaPost, type RaCommandCenter, type RaTwinResult } from "@/api/revenueAssurance";

const field = "rounded-md border border-input bg-background px-2 py-1 text-sm block w-full";
const MONEY_FIELDS = ["avgRevenueMinor", "avgHotelCostMinor", "avgTransportCostMinor", "avgOtherVariableCostMinor", "coordinatorMonthlyCostMinor"] as const;
const COUNT_FIELDS = ["casesPerMonth", "coordinators", "casesPerCoordinator"] as const;
const CHANGES = ["casesDeltaBps", "priceDeltaBps", "hotelCostDeltaBps", "transportCostDeltaBps"] as const;

function Counts({ title, rows }: { title: string; rows: Record<string, number> }) {
  const { t } = useTranslation();
  const entries = Object.entries(rows);
  return (
    <div>
      <h3 className="font-medium">{title}</h3>
      {entries.length ? <ul>{entries.map(([k, n]) => <li key={k}><bdi>{t(`ra.source.${k}`, { defaultValue: k })}</bdi>: {n}</li>)}</ul> : <p className="text-muted-foreground">{t("ra.none")}</p>}
    </div>
  );
}

/** Agency financial intelligence: what the agency's own cases earn and cost. A missing figure is shown as missing, never as zero. */
export function Intelligence({ data }: { data: RaCommandCenter }) {
  const { t } = useTranslation();
  return (
    <section className="kx-card space-y-3 p-4 text-sm" data-testid="ra-intelligence">
      <h2 className="text-lg font-semibold">{t("ra.intel.title")}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Counts title={t("ra.intel.sources")} rows={data.acquisitionSources ?? {}} />
        <Counts title={t("ra.intel.load")} rows={data.coordinatorLoad ?? {}} />
        <Counts title={t("ra.intel.partners")} rows={data.partnerPerformance ?? {}} />
      </div>
      {data.money.map((m) => (
        <div key={m.currency}>
          <h3 className="font-medium">{t("ra.intel.ageing")} (<bdi>{m.currency}</bdi>)</h3>
          <ul className="flex flex-wrap gap-4">
            {(["0_30", "31_60", "61_90", "90_PLUS"] as const).map((b) => <li key={b}>{t(`ra.intel.age.${b}`)}: <bdi>{money(m.receivableAgeing?.[b], m.currency)}</bdi></li>)}
          </ul>
        </div>
      ))}
      <div>
        <h3 className="font-medium">{t("ra.intel.packages")}</h3>
        <ul>{(data.packages ?? []).map((p) => <li key={`${p.templateId}:${p.currency}`}><bdi>{p.templateId}</bdi> · {t("ra.intel.complete", { done: p.completeCases, all: p.cases })} · {t("ra.money.margin")}: <bdi>{money(p.marginMinor, p.currency)}</bdi></li>)}</ul>
      </div>
      <div>
        <h3 className="font-medium">{t("ra.intel.cases")}</h3>
        <ul>
          {(data.caseEconomics ?? []).map((c) => (
            <li key={c.caseId}>
              <bdi>{c.caseId}</bdi> · {t("ra.money.revenue")}: <bdi>{money(c.agencyRevenueMinor, c.currency)}</bdi> · {t("ra.intel.known")}: <bdi>{money(c.knownCostMinor, c.currency)}</bdi> · {t("ra.money.margin")}: <bdi>{money(c.contributionMarginMinor, c.currency)}</bdi>
              {c.unknownCostKinds.length ? <> · {t("ra.intel.missing")}: {c.unknownCostKinds.map((k) => t(`ra.cost.${k}`, { defaultValue: k })).join("، ")}</> : null}
              {c.includesEstimates ? <> · {t("ra.intel.estimated")}</> : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Business twin: a what-if on figures the agency types in. Nothing is stored or executed. */
export function Twin({ party }: { party: string }) {
  const { t } = useTranslation();
  const sim = useRaPost<Record<string, unknown>, RaTwinResult>(() => raPath.agency(party, "twin"));
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const num = (k: string, scale = 1) => Math.round(Number(d.get(k) || 0) * scale);
    sim.mutate({
      baseline: { currency: String(d.get("currency")).toUpperCase(), ...Object.fromEntries(MONEY_FIELDS.map((k) => [k, num(k, 100)])), ...Object.fromEntries(COUNT_FIELDS.map((k) => [k, num(k)])) },
      change: { ...Object.fromEntries(CHANGES.map((k) => [k, num(k, 100)])), coordinatorsDelta: num("coordinatorsDelta") },
    });
  };
  const r = sim.data;
  return (
    <section className="kx-card space-y-2 p-4 text-sm">
      <h2 className="text-lg font-semibold">{t("ra.twin.title")}</h2>
      <p className="text-muted-foreground">{t("ra.twin.hint")}</p>
      <form className="grid gap-2 sm:grid-cols-2" onSubmit={submit} data-testid="ra-twin">
        <label>{t("ra.currency")}<input className={field} name="currency" defaultValue="EGP" maxLength={3} required /></label>
        {[...COUNT_FIELDS, ...MONEY_FIELDS].map((k) => <label key={k}>{t(`ra.twin.f.${k}`)}<input className={field} type="number" min="0" step={k.endsWith("Minor") ? "0.01" : "1"} name={k} required /></label>)}
        {CHANGES.map((k) => <label key={k}>{t(`ra.twin.f.${k}`)}<input className={field} type="number" min="-100" step="0.01" name={k} defaultValue="0" /></label>)}
        <label>{t("ra.twin.f.coordinatorsDelta")}<input className={field} type="number" step="1" name="coordinatorsDelta" defaultValue="0" /></label>
        <Button type="submit" size="sm" disabled={sim.isPending}>{t("ra.twin.run")}</Button>
      </form>
      {sim.error ? <p role="alert" className="font-medium text-destructive">{t("ra.failed")}</p> : null}
      {r ? (
        <div role="status">
          <p className="font-medium">{t("ra.twin.delta")}: <bdi>{money(r.contributionDeltaMinor, r.currency)}</bdi></p>
          {(["baseline", "scenario"] as const).map((k) => <p key={k}>{t(`ra.twin.${k}`)}: {t("ra.twin.served")} {r[k].servedCases} · {t("ra.twin.unserved")} {r[k].unservedCases} · {t("ra.money.margin")} <bdi>{money(r[k].contributionMinor, r.currency)}</bdi></p>)}
        </div>
      ) : null}
    </section>
  );
}
