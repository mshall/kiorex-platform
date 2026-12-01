import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Badge, Banner, Card, Row, Screen, T } from "@/components/ui";
import { formatDayLong } from "@/lib/format";
import { reportNeedsCaution, sortReports, useImagingReports, type ImagingReportItem } from "@/modules/imaging/api";

/** Released imaging reports across the patient's centres. The platform reads them through from the centre and stores nothing. */
function ReportCard({ r }: { r: ImagingReportItem }) {
  const { t, i18n } = useTranslation();
  const caution = reportNeedsCaution(r);
  return (
    <Card testID="imaging-report" style={{ gap: 6 }} onPress={() => router.push({ pathname: "/imaging/report/[facilityId]/[reportId]", params: { facilityId: r.facilityId, reportId: r.reportId } } as never)}
      accessibilityLabel={`${t(`imaging.modality.${r.modality}`, { defaultValue: r.modality })}. ${r.facilityName}. ${t(`imaging.results.state.${r.state}`, { defaultValue: r.state })}`}>
      <Row style={{ justifyContent: "space-between" }}>
        <Badge tone={caution ? "warning" : "success"} icon={caution ? "alert" : "file"} label={t(`imaging.results.state.${r.state}`, { defaultValue: r.state })} testID="imaging-report-state" />
        <T variant="caption" muted>{t(`imaging.modality.${r.modality}`, { defaultValue: r.modality })}</T>
      </Row>
      <T variant="h2">{r.facilityName}</T>
      {r.signedAt ? <T variant="small" muted>{t("imaging.results.signedOn", { date: formatDayLong(r.signedAt, i18n.language) })}</T> : null}
    </Card>
  );
}

function Body() {
  const { t } = useTranslation();
  const q = useImagingReports();
  const items = sortReports(q.data?.items ?? []);
  return (
    <Screen testID="imaging-results" style={{ gap: 12 }}>
      <T muted>{t("imaging.results.hint")}</T>
      {q.data?.unavailable?.length ? <Banner tone="warning" body={t("imaging.results.centreDown")} testID="imaging-results-partial" /> : null}
      {q.isLoading ? <LoadingState /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !items.length ? <EmptyState icon="file" title={t("imaging.results.empty")} hint={t("imaging.results.emptyHint")} /> : items.map((r) => <ReportCard key={`${r.facilityId}-${r.reportId}`} r={r} />)}
    </Screen>
  );
}
export default function ImagingResultsScreen() { return <RequireAuth><Body /></RequireAuth>; }
