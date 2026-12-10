import { useTranslation } from "react-i18next";
import { Wallet } from "lucide-react";
import { useProFinance, type Finance } from "@/api/professional";
import { PageHeader, StatusChip } from "@/components/kit";
import { formatDate, formatMinor } from "@/lib/format";
import { Gate, Loaded, Nothing, ProNav, Section, Totals } from "./shared";

export function Ledger({ data }: { data: Finance }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Totals totals={data.totals} />
      {data.entries.length === 0 ? <Nothing /> : (
        <ul className="divide-y divide-border text-sm">
          {data.entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><span className="font-medium">{t(`pro.finance.kind.${e.kind}`, e.kind)}</span><span className="block text-muted-foreground">{[e.orgRef, formatDate(e.occurredAt, i18n.language)].filter(Boolean).join(" · ")}</span></span>
              <span className="flex items-center gap-2"><span className="font-semibold">{formatMinor(e.amountMinor, i18n.language, e.currency)}</span><StatusChip tone={e.status === "SETTLED" ? "success" : "warning"}>{t(`pro.finance.${e.status === "SETTLED" ? "settled" : "outstanding"}`)}</StatusChip></span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Body() {
  const { t } = useTranslation();
  const q = useProFinance();
  return <Loaded q={q}>{(data) => <Section title={t("pro.finance.mine")} testId="pro-finance"><Ledger data={data} /></Section>}</Loaded>;
}

export default function ProFinancePage() {
  const { t } = useTranslation();
  return (
    <Gate>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.nav.finance")} hint={t("pro.finance.hint")} icon={<Wallet />} />
        <ProNav />
        <Body />
      </div>
    </Gate>
  );
}
