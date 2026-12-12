import { useTranslation } from "react-i18next";
import { usePrescriptions, type VaultItem } from "@/api/services";
import { useRxWalletExtras } from "@/api/rxWallet";
import { PrescriptionCardV2 } from "@/components/PrescriptionCardV2";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isActiveStatus, walletStatus } from "@/lib/rxWallet";

/** One row decides its own tab from its status; the status needs the optional wallet answer, so each row loads it (same query the card uses, de-duplicated by the query cache). */
function Row({ item, tab }: { item: VaultItem; tab: "all" | "active" | "history" }) {
  const x = useRxWalletExtras(item.id);
  const e = x.data ?? null;
  const rxState = e?.rxState ?? (item as { rxState?: string }).rxState ?? (item.signedAt ? "ACTIVE" : null);
  const s = walletStatus({ rxState, verdicts: e?.verdicts, requiresAuthorisation: e?.requiresAuthorisation, expiresAt: e?.expiresAt });
  if (tab === "active" && !isActiveStatus(s)) return null;
  if (tab === "history" && isActiveStatus(s)) return null;
  return <li><PrescriptionCardV2 item={item} /></li>;
}

/** KXM UX-02: My prescriptions / Active / History. OFF unless VITE_RX_WALLET_V2=true (see RecordsPage). */
export function RxWallet() {
  const { t } = useTranslation();
  const q = usePrescriptions();
  if (q.isLoading) return <div role="status" aria-label={t("rxw.loading")}><CardSkeleton rows={2} /></div>;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const items = q.data ?? [];
  if (items.length === 0) return <EmptyState title={t("rxw.empty.title")} hint={t("rxw.empty.hint")} />;
  return (
    <div className="space-y-4" data-testid="rxw-wallet">
      <p className="text-sm text-muted-foreground">{t("rxw.intro")}</p>
      <Tabs defaultValue="all">
        <TabsList aria-label={t("rxw.title")}>
          {(["all", "active", "history"] as const).map((k) => <TabsTrigger key={k} value={k}>{t(`rxw.tabs.${k}`)}</TabsTrigger>)}
        </TabsList>
        {(["all", "active", "history"] as const).map((k) => (
          <TabsContent key={k} value={k}><ul className="space-y-4" data-testid={`rxw-list-${k}`}>{items.map((r) => <Row key={r.id} item={r} tab={k} />)}</ul></TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
