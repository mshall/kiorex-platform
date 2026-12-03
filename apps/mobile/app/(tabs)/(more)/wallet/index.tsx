import { useState } from "react";
import { useTranslation } from "react-i18next";
import { router } from "expo-router";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Banner, Button, Card, Chip, Row, Screen, T } from "@/components/ui";
import { formatDayLong } from "@/lib/format";
import { shareable, sortCurrentFirst, walletLabelKey, walletState, walletTone } from "@/modules/diagnostics/correction";
import { useCreateShare, useRevokeShare, useShares, useWalletReports, useWalletTrends } from "@/modules/diagnostics/api";

/** Diagnostic Wallet (ADR-100): reports with their verification status, trends that only join comparable results, secure shares. */
function Body() {
  const { t, i18n } = useTranslation(); const lang = i18n.language;
  const [tab, setTab] = useState<"reports" | "trends" | "shares">("reports");
  const reports = useWalletReports(); const trends = useWalletTrends(); const shares = useShares(); const create = useCreateShare(); const revoke = useRevokeShare();
  const [picked, setPicked] = useState<string[]>([]); const [link, setLink] = useState<string | null>(null);
  const off = reports.error instanceof ApiError && reports.error.isFeatureDisabled;
  return (
    <Screen testID="wallet" style={{ gap: 12 }}>
      <T muted>{t("dx.wallet.hint")}</T>
      <Row gap={8} style={{ flexWrap: "wrap" }}>{(["reports", "trends", "shares"] as const).map((k) => <Chip key={k} testID={`wallet-tab-${k}`} label={t(`dx.wallet.tab.${k}`)} selected={tab === k} onPress={() => setTab(k)} />)}</Row>
      {reports.isLoading ? <LoadingState /> : off ? <UnavailableState featureKey={(reports.error as ApiError).featureKey} scope={(reports.error as ApiError).details?.scope as string | undefined} /> : reports.error ? <ErrorState error={reports.error} onRetry={() => void reports.refetch()} /> : (
        <>
          {tab === "reports" && (!reports.data?.items.length ? <Card><T>{t("dx.wallet.none")}</T><T variant="small" muted>{t("dx.wallet.noneHint")}</T></Card> : sortCurrentFirst(reports.data.items).map((r) => (
            <Card key={r.id} testID="wallet-item" style={{ gap: 6, opacity: walletState(r) === "superseded" ? 0.7 : 1 }} onPress={r.kind === "LAB_STRUCTURED" ? () => router.push({ pathname: "/wallet/[id]", params: { id: r.id } }) : undefined}>
              <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{r.title ?? t("dx.wallet.title")}</T><Badge testID="wallet-item-state" label={t(walletLabelKey(walletState(r)), { n: r.reportVersion ?? 1 })} tone={walletTone(walletState(r))} /></Row>
              {r.performingLab ? <T variant="small" muted>{t("dx.wallet.provenance", { lab: r.performingLab.name })}</T> : null}
              {r.signedAt || r.collectedAt ? <T variant="small" muted>{formatDayLong((r.collectedAt ?? r.signedAt)!, lang)}</T> : null}
              {shareable(r) ? <Button small variant={picked.includes(r.id) ? "primary" : "secondary"} title={t("dx.wallet.share")} onPress={() => setPicked((c) => c.includes(r.id) ? c.filter((x) => x !== r.id) : [...c, r.id])} /> : null}
            </Card>)))}
          {tab === "trends" && (<><T variant="small" muted testID="trend-rule">{t("dx.wallet.trendsHint")}</T>{!trends.data?.items.length ? <Card><T>{t("dx.wallet.trendNone")}</T></Card> : trends.data.items.map((x) => (
            <Card key={x.analyteKey} testID="trend" style={{ gap: 6 }}>
              <T weight="semibold">{x.analyteName}</T>
              {x.series.map((s, i) => <Card key={i} style={{ gap: 2 }}><T variant="caption" muted>{s.method ?? ""} · {s.unit}</T>{s.points.map((p) => <T key={p.recordId} variant="small">{p.at ? formatDayLong(p.at, lang) : ""}: {p.value} {p.unit}{p.originalUnit && p.originalUnit !== p.unit ? ` (${p.originalValue} ${p.originalUnit})` : ""}</T>)}</Card>)}
              {x.separate.length ? <><T variant="small" weight="semibold">{t("dx.wallet.separateTitle")}</T>{x.separate.map((s) => <T key={s.recordId} variant="small" muted>{String(s.originalValue)} {s.originalUnit ?? ""} · {t(`dx.wallet.sep.${s.reason}`)}</T>)}</> : null}
            </Card>))}</>)}
          {tab === "shares" && (
            <>
              <T variant="small" muted>{t("dx.wallet.sharesHint")}</T>
              <Button testID="share-create" disabled={!picked.length || create.isPending} loading={create.isPending} title={`${t("dx.wallet.create")} (${picked.length})`} onPress={() => create.mutate({ recordIds: picked, hours: 24 }, { onSuccess: (s) => { setLink(s.url); setPicked([]); } })} />
              {link ? <Banner tone="success" title={t("dx.wallet.created")} body={link} /> : null}
              {(shares.data ?? []).map((s) => <Card key={s.id} testID="share-row" style={{ gap: 4 }}><T variant="small">{s.label ?? s.id} · {t(`dx.wallet.shareStatus.${s.status}`, { date: formatDayLong(s.expiresAt, lang) })}</T><T variant="caption" muted>{t("dx.wallet.opened", { count: s.accessCount })}</T>{s.status === "ACTIVE" ? <Button small variant="secondary" title={t("dx.wallet.end")} onPress={() => revoke.mutate(s.id)} /> : null}</Card>)}
            </>)}
        </>)}
    </Screen>
  );
}
export default function WalletScreen() { return <RequireAuth><Body /></RequireAuth>; }
