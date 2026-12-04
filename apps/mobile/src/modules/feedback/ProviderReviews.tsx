import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Stars } from "@/components/bits";
import { LoadingState } from "@/components/states";
import { Badge, Card, Row, T } from "@/components/ui";
import { formatNumber } from "@/lib/format";
import { useTheme } from "@/theme";
import { labelOf, useProviderReviews, useProviderSummary, type ProviderType } from "./api";

/** Profile reviews (contracts 1.64.0): average, verified count, 5→1 distribution, per-aspect averages, latest verified reviews with the provider's reply. */
export function ProviderReviewsCard({ type, providerRef }: { type: ProviderType; providerRef: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { colors } = useTheme();
  const s = useProviderSummary(type, providerRef);
  const l = useProviderReviews(type, providerRef);
  const max = Math.max(1, ...Object.values(s.data?.distribution ?? { x: 0 }));
  return (
    <Card testID="provider-reviews" style={{ gap: 12 }}>
      <T variant="h2" accessibilityRole="header">{t("fb.summary.title")}</T>
      {s.isLoading ? <LoadingState /> : !s.data?.count ? (
        <View><T weight="medium">{t("fb.summary.empty")}</T><T variant="small" muted>{t("fb.summary.emptyHint")}</T></View>
      ) : (
        <>
          <Row gap={14} accessibilityLabel={t("fb.summary.ratingAria", { avg: formatNumber(s.data.average, lang), count: s.data.count })} accessible>
            <T style={{ fontSize: 40, fontWeight: "700" }} testID="rating-average">{formatNumber(s.data.average, lang)}</T>
            <View style={{ gap: 4 }}><Stars value={s.data.average} size={18} /><T variant="small" muted>{t("fb.summary.count", { count: s.data.count })}</T>{s.data.isNew ? <Badge tone="ocean" icon="star" label={t("fb.summary.new")} /> : null}</View>
          </Row>
          <View style={{ gap: 4, direction: "ltr" }} accessibilityLabel={t("fb.summary.distribution")}>
            {[5, 4, 3, 2, 1].map((n) => { const c = s.data!.distribution[String(n)] ?? 0; return (
              <Row key={n} gap={8} accessible accessibilityLabel={t("fb.summary.starsRow", { n, count: c })}>
                <T variant="caption" style={{ width: 12 }}>{n}</T>
                <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.ground, overflow: "hidden" }}><View style={{ width: `${(c / max) * 100}%`, height: 8, backgroundColor: colors.pulse }} /></View>
                <T variant="caption" muted style={{ width: 28 }}>{c}</T>
              </Row>
            ); })}
          </View>
          {s.data.dimensions.length ? (
            <View style={{ gap: 6 }} testID="rating-aspects">
              <T variant="caption" weight="semibold" muted>{t("fb.summary.byAspect")}</T>
              {s.data.dimensions.map((d) => <Row key={d.key} style={{ justifyContent: "space-between" }}><T variant="small">{labelOf(d, lang)}</T><T variant="small" weight="semibold">{formatNumber(d.average, lang)}</T></Row>)}
            </View>
          ) : null}
          {(l.data?.items ?? []).slice(0, 5).map((r) => (
            <View key={r.id} testID="public-review" style={{ gap: 4, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
              <Row style={{ justifyContent: "space-between" }}><Row gap={6}><T weight="semibold">{r.author ?? t("fb.list.anonymous")}</T><Stars value={r.overall} /></Row><Badge tone="success" icon="check" label={t("fb.list.verified")} /></Row>
              {r.comment ? <T>{r.comment}</T> : null}
              {r.reply ? <View style={{ backgroundColor: colors.soft, borderRadius: 10, padding: 10 }}><T variant="caption" weight="semibold" color={colors.ink}>{t("fb.list.reply")}</T><T variant="small">{r.reply.text}</T></View> : null}
            </View>
          ))}
        </>
      )}
    </Card>
  );
}
