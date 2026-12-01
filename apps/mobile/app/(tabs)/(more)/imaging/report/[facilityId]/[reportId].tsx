import { useState } from "react";
import { Linking, Share } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Badge, Banner, Button, Card, Chip, Row, Screen, Sheet, T } from "@/components/ui";
import { formatDayLong } from "@/lib/format";
import { SHARE_HOURS, documentIsRtl, isSafeViewerUrl, reportNeedsCaution, useImagingReport, useReportImages, useShareReport, type ShareAudience } from "@/modules/imaging/api";

/** One released report: the signed text, how to check it is genuine, the viewer link (when the centre offers it) and sharing. Arabic documents render right to left. */
function Body() {
  const { t, i18n } = useTranslation(); const lang = i18n.language;
  const { facilityId = "", reportId = "" } = useLocalSearchParams<{ facilityId: string; reportId: string }>();
  const q = useImagingReport(facilityId, reportId); const images = useReportImages(); const share = useShareReport();
  const [msg, setMsg] = useState<string | null>(null); const [sheet, setSheet] = useState(false); const [audience, setAudience] = useState<ShareAudience>("REFERRER"); const [hours, setHours] = useState<number>(72); const [done, setDone] = useState<{ url: string; expiresAt: string } | null>(null);
  const notFound = q.error instanceof ApiError && q.error.status === 404;
  if (q.isLoading) return <Screen testID="imaging-report-detail"><LoadingState /></Screen>;
  if (notFound) return <Screen testID="imaging-report-detail"><EmptyState icon="file" title={t("imaging.results.notFound")} /></Screen>;
  if (q.error || !q.data) return <Screen testID="imaging-report-detail"><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Screen>;
  const d = q.data.document; const rtl = documentIsRtl(d.language); const dir = { textAlign: rtl ? "right" : "left", writingDirection: rtl ? "rtl" : "ltr" } as const;
  const caution = reportNeedsCaution({ state: d.state });
  const openImages = () => { setMsg(null); images.mutate({ facilityId, reportId }, { onSuccess: (o) => { if (isSafeViewerUrl(o.viewerUrl)) void Linking.openURL(o.viewerUrl); else setMsg(t("imaging.results.imagesFailed")); }, onError: (e) => setMsg(e instanceof ApiError && e.code === "IMAGES_NOT_OFFERED" ? t("imaging.results.imagesNotOffered") : t("imaging.results.imagesFailed")) }); };
  const create = () => share.mutate({ facilityId, reportId, audience, expiresInHours: hours }, { onSuccess: (o) => { setDone({ url: o.url, expiresAt: o.expiresAt }); setMsg(null); }, onError: () => { setSheet(false); setMsg(t("imaging.results.shareFailed")); } });
  return (
    <>
      <Screen testID="imaging-report-detail" style={{ gap: 12 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <Badge tone={caution ? "warning" : "success"} icon={caution ? "alert" : "file"} label={t(`imaging.results.state.${d.state}`, { defaultValue: d.state })} testID="imaging-report-detail-state" />
          <T variant="caption" muted>{t(`imaging.modality.${d.modality}`, { defaultValue: d.modality })}</T>
        </Row>
        <T variant="h2" accessibilityRole="header">{d.procedure || t(`imaging.modality.${d.modality}`, { defaultValue: d.modality })}</T>
        <T muted>{d.centreName} · {formatDayLong(d.signedAt, lang)}</T>
        {caution ? <Banner tone="warning" body={t("imaging.results.supersededNote")} testID="imaging-report-superseded" /> : null}
        {msg ? <Banner tone="warning" body={msg} testID="imaging-report-message" /> : null}
        <Card style={{ gap: 10 }} testID="imaging-report-body">
          <T variant="h2" style={dir}>{t("imaging.results.impression")}</T><T style={dir} testID="imaging-report-impression">{d.impression}</T>
          <T variant="h2" style={dir}>{t("imaging.results.findings")}</T><T style={dir}>{d.findings}</T>
          <T variant="h2" style={dir}>{t("imaging.results.technique")}</T><T style={dir}>{d.technique}</T>
          <T variant="small" muted>{t("imaging.results.signedBy", { name: d.signedBy })} · {t("imaging.results.accession", { no: d.accession })}</T>
        </Card>
        <Card style={{ gap: 6 }} testID="imaging-report-verify">
          <T variant="h2" accessibilityRole="header">{t("imaging.results.verifyHeading")}</T>
          <T variant="small" muted>{t("imaging.results.verifyBody")}</T>
          <T weight="semibold" selectable>{t("imaging.results.code", { code: d.verificationCode })}</T>
        </Card>
        {q.data.imagesAvailable && !caution ? (<><Button testID="imaging-report-images" icon="image" loading={images.isPending} title={t("imaging.results.viewImages")} onPress={openImages} /><T variant="small" muted>{t("imaging.results.imagesNote")}</T></>) : null}
        {!caution ? <Button testID="imaging-report-share" variant="secondary" icon="upload" title={t("imaging.results.share")} onPress={() => { setDone(null); setSheet(true); }} /> : null}
        <T variant="small" muted>{t("imaging.results.disclaimer")}</T>
      </Screen>
      <Sheet visible={sheet} onClose={() => setSheet(false)} title={t("imaging.results.shareTitle")} testID="imaging-share-sheet"
        footer={done ? <Button testID="imaging-share-send" icon="upload" title={t("imaging.results.shareCopy")} onPress={() => void Share.share({ message: done.url })} /> : <Button testID="imaging-share-confirm" loading={share.isPending} title={t("imaging.results.shareConfirm")} onPress={create} />}>
        {done ? <T testID="imaging-share-done">{t("imaging.results.shareDone", { date: formatDayLong(done.expiresAt, lang) })}</T> : (
          <>
            <Row style={{ flexWrap: "wrap" }}>
              <Chip testID="imaging-share-referrer" selected={audience === "REFERRER"} label={t("imaging.results.shareReferrer")} onPress={() => setAudience("REFERRER")} />
              <Chip testID="imaging-share-third" selected={audience === "THIRD_PARTY"} label={t("imaging.results.shareThird")} onPress={() => setAudience("THIRD_PARTY")} />
            </Row>
            <T variant="small" muted>{t("imaging.results.shareFor")}</T>
            <Row style={{ flexWrap: "wrap" }}>{SHARE_HOURS.map((h) => <Chip key={h} selected={hours === h} label={h === 168 ? t("imaging.results.days", { count: 7 }) : t("imaging.results.hours", { count: h })} onPress={() => setHours(h)} />)}</Row>
            <T variant="small" muted>{t("imaging.results.shareBody")}</T>
          </>
        )}
      </Sheet>
    </>
  );
}
export default function ImagingReportScreen() { return <RequireAuth><Body /></RequireAuth>; }
