import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Button, Card, Checkbox, Field, Row, Screen, T } from "@/components/ui";
import { formatDayLong, formatMoney } from "@/lib/format";
import { useLabCompare, type CompareLab } from "@/modules/diagnostics/api";

function LabCard({ l }: { l: CompareLab }) {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const a = l.accreditation;
  return (
    <Card testID="compare-lab" style={{ gap: 6 }}>
      <Row style={{ justifyContent: "space-between" }}><T weight="semibold">{l.name}</T>{l.rank ? <Badge label={`#${l.rank}`} tone="ocean" /> : null}</Row>
      {l.totalMinor !== undefined ? <T testID="compare-total" variant="large">{t("dx.compare.total")}: {formatMoney(l.totalMinor / 100, lang)}</T> : null}
      <T variant="small" muted>{t("dx.compare.tat")}: {l.turnaroundHours != null ? t("dx.compare.hours", { count: l.turnaroundHours }) : t("dx.compare.tatUnknown")} · {l.distanceKm != null ? t("dx.compare.distance", { km: l.distanceKm }) : t("dx.compare.distanceUnknown")}</T>
      <T variant="small" muted>{l.homeCollection ? t("dx.compare.homeYes") : t("dx.compare.homeNo")}</T>
      {a.status === "VERIFIED" ? <T testID="compare-accredited" variant="small">{t("dx.compare.accredited", { body: a.body, date: formatDayLong(a.validUntil, lang) })}</T> : <T testID="compare-not-verified" variant="small" muted>{t("dx.compare.notVerified")}</T>}
      {l.missing ? <T variant="small">{t("dx.compare.missing", { codes: l.missing.join(", ") })}</T> : null}
    </Card>
  );
}

/** Lab comparison (ADR-101). The ranking never uses commission; accreditation shows only from a verified record. */
function Body() {
  const { t } = useTranslation(); const p = useLocalSearchParams<{ orderId?: string; tests?: string }>();
  const [text, setText] = useState(String(p.tests ?? "")); const [home, setHome] = useState(false); const [tests, setTests] = useState<string[]>(String(p.tests ?? "").split(",").filter(Boolean));
  const q = useLabCompare({ tests, orderId: p.orderId ? String(p.orderId) : undefined, home }); const off = q.error instanceof ApiError && q.error.isFeatureDisabled; const d = q.data;
  return (
    <Screen testID="compare" style={{ gap: 12 }}>
      <T muted>{t("dx.compare.hint")}</T>
      {!p.orderId ? <><Field testID="compare-input" label={t("dx.compare.tests")} value={text} onChangeText={setText} autoCapitalize="characters" autoCorrect={false} style={{ writingDirection: "ltr", textAlign: "left" }} /><Checkbox checked={home} onChange={setHome} label={t("dx.compare.home")} /><Button testID="compare-go" title={t("dx.compare.go")} onPress={() => setTests(text.split(/[,\s]+/).filter(Boolean))} /></> : null}
      <T variant="caption" muted>{t("dx.compare.rankNote")}</T>
      {q.isLoading ? <LoadingState /> : off ? <UnavailableState featureKey={(q.error as ApiError).featureKey} scope={(q.error as ApiError).details?.scope as string | undefined} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !d ? null : (
        <>
          {d.ranked.length ? d.ranked.map((l) => <LabCard key={l.labId} l={l} />) : <Card><T>{t("dx.compare.none")}</T></Card>}
          {d.split.reason !== "NOT_NEEDED" ? <T variant="small" testID="compare-split">{t(`dx.compare.split.${d.split.reason}`)}</T> : null}
          {d.partial.length ? <><T weight="semibold">{t("dx.compare.partialTitle")}</T>{d.partial.map((l) => <LabCard key={l.labId} l={l} />)}</> : null}
        </>)}
    </Screen>
  );
}
export default function CompareScreen() { return <RequireAuth><Body /></RequireAuth>; }
