import { useLocalSearchParams } from "expo-router";
import { walletLabelKey, walletState, walletTone } from "@/modules/diagnostics/correction";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Banner, Card, Row, Screen, T } from "@/components/ui";
import { useWalletReport } from "@/modules/diagnostics/api";

/** One structured report: the ORIGINAL value, unit, interval and method exactly as the lab released them, with who performed it. A withdrawn report shows no values. */
function Body() {
  const { t } = useTranslation(); const { id } = useLocalSearchParams<{ id: string }>(); const q = useWalletReport(String(id ?? ""));
  const off = q.error instanceof ApiError && q.error.isFeatureDisabled; const r = q.data;
  return (
    <Screen testID="wallet-report" style={{ gap: 12 }}>
      {q.isLoading ? <LoadingState /> : off ? <UnavailableState featureKey={(q.error as ApiError).featureKey} scope={(q.error as ApiError).details?.scope as string | undefined} /> : !r ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <Row style={{ justifyContent: "space-between" }}><T variant="large">{r.title ?? t("dx.wallet.title")}</T><Badge testID="wallet-report-state" label={t(walletLabelKey(walletState(r)), { n: r.reportVersion ?? 1 })} tone={walletTone(walletState(r))} /></Row>
          {walletState(r) === "superseded" ? <Banner testID="superseded-banner" tone="warning" title={t("dx.wallet.correction.supersededTitle")} body={t("dx.wallet.correction.supersededBody")} /> : walletState(r) === "corrected" ? <Banner testID="corrected-banner" tone="ink" body={t("dx.wallet.correction.correctedBody", { n: r.reportVersion ?? 2 })} /> : null}
          {r.withdrawn ? <Banner testID="withdrawn-banner" tone="danger" body={t("dx.wallet.withdrawnHint", { reason: t(`dx.wallet.reason.${r.withdrawnReason ?? "OTHER"}`) })} /> : null}
          {r.performingLab ? <T variant="small" muted>{t("dx.wallet.provenance", { lab: r.performingLab.name })} · {t("dx.wallet.version", { n: r.reportVersion ?? 1 })}</T> : null}
          {r.results.map((x, i) => (
            <Card key={i} testID="result-row" style={{ gap: 2 }}>
              <T weight="semibold">{x.analyteName}</T>
              <T forceLatin>{String(x.value)} {x.unit ?? ""}</T>
              <T variant="small" muted>{t("dx.wallet.interval")}: {x.refText ?? (x.refLow != null || x.refHigh != null ? `${x.refLow ?? ""} - ${x.refHigh ?? ""}` : "-")}{x.method ? ` · ${x.method}` : ""}</T>
            </Card>))}
          {r.verification.status === "VERIFIED" ? <T variant="caption" muted>{t("dx.wallet.integrity", { ref: r.verification.verifyRef ?? "-" })}</T> : null}
        </>)}
    </Screen>
  );
}
export default function WalletReportScreen() { return <RequireAuth><Body /></RequireAuth>; }
