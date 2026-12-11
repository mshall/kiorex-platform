import { useState } from "react";
import { Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { Icon } from "@/components/Icon";
import { EmptyState, LoadingState } from "@/components/states";
import { Badge, Banner, Button, Card, Chip, Field, Row, Screen, T } from "@/components/ui";
import { useTheme } from "@/theme";
import { labelOf, useReviewForm, useSubmitReview, type FormSource, type SubmitResult } from "./api";

const MIN_TOUCH = 44;

/** Accessible 1-5 stars: each star is a radio with its word ("Excellent"); 44 pt targets. */
export function StarPicker({ value, onChange, label, size = 34, testID }: { value: number; onChange: (n: number) => void; label: string; size?: number; testID?: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", gap: 4, direction: "ltr" }} testID={testID}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} testID={testID ? `${testID}-${n}` : undefined} onPress={() => onChange(n)} accessibilityRole="radio" accessibilityState={{ checked: value === n }}
          accessibilityLabel={t("fb.form.starAria", { n, word: t(`fb.form.stars.${n}`) })} hitSlop={4}
          style={{ width: Math.max(MIN_TOUCH, size + 8), height: Math.max(MIN_TOUCH, size + 8), alignItems: "center", justifyContent: "center" }}>
          <Icon name="star" size={size} color={n <= value ? colors.pulse : colors.border} fill={n <= value ? colors.pulse : "none"} />
        </Pressable>
      ))}
    </View>
  );
}


/**
 * The one Kiorly review screen (contracts 1.64.0) for every provider type: overall stars (required), the type's own questions and tags, an optional comment, and the
 * 0-10 "would recommend" for product links. Offensive wording is held for a check (the patient is told kindly); personal data is hidden before publishing.
 */
export function FeedbackScreen({ source }: { source: FormSource }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { colors } = useTheme();
  const invite = "token" in source;
  const q = useReviewForm(source);
  const send = useSubmitReview(source);
  const [overall, setOverall] = useState<number | null>(null);
  const [dims, setDims] = useState<Record<string, number> | null>(null);
  const [tags, setTags] = useState<string[] | null>(null);
  const [comment, setComment] = useState<string | null>(null);
  const [nps, setNps] = useState<number | null | undefined>(undefined);
  const [tried, setTried] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);

  if (q.isLoading) return <Screen><LoadingState /></Screen>;
  if (q.error || !q.data) {
    const c = q.error instanceof ApiError ? q.error.code : undefined;
    return <Screen testID="fb-error"><EmptyState icon="alert" title={t(`fb.form.err.${c === "SURVEY_EXPIRED" ? "expired" : c === "SURVEY_INVALID" ? "invalid" : c === "FEATURE_DISABLED" ? "off" : "generic"}`)} /></Screen>;
  }
  const f = q.data;
  const r = f.review;
  const o = overall ?? r?.overall ?? 0;
  const d = dims ?? Object.fromEntries(Object.entries(r?.dimensions ?? {}).filter(([k]) => k !== "overall"));
  const tg = tags ?? r?.tags ?? [];
  const cm = comment ?? r?.comment ?? "";
  const np = nps === undefined ? r?.recommendNps ?? null : nps;
  const name = (lang.startsWith("ar") ? f.providerName.ar : f.providerName.en) ?? t(`fb.type.${f.providerType}`);
  const details = f.config.dimensions.filter((x) => x.key !== "overall" && !(f.askRecommend && x.key === "recommend"));
  const errCode = send.error instanceof ApiError ? send.error.code : undefined;

  if (result) {
    const msg = result.outcome === "PENDING_MODERATION" ? "fb.thanks.pending" : result.outcome === "NO_COMMENT" ? "fb.thanks.noComment" : "fb.thanks.published";
    return (
      <Screen testID="fb-thanks" style={{ gap: 14 }}>
        <Card style={{ alignItems: "center", gap: 10, paddingVertical: 28 }}>
          <Icon name="check" size={40} color={colors.success} />
          <T variant="title" accessibilityRole="header">{t("fb.thanks.title")}</T>
          <T muted style={{ textAlign: "center" }} testID="fb-thanks-outcome">{t(msg)}</T>
          {result.stripped.length ? <T variant="caption" muted>{t("fb.thanks.stripped")}</T> : null}
        </Card>
      </Screen>
    );
  }
  if (!f.completed) return <Screen><Banner tone="ink" body={t("fb.form.notCompleted")} testID="fb-not-completed" /></Screen>;
  if (r && !f.editable) return <Screen><Banner tone="ink" body={t("fb.form.closed")} testID="fb-closed" /></Screen>;

  const submit = () => {
    setTried(true);
    if (!o) return;
    const recommend: Record<string, number> = f.askRecommend && np !== null && f.config.dimensions.some((x) => x.key === "recommend") ? { recommend: Math.max(1, Math.ceil(np / 2)) } : {};
    send.mutate({ overall: o, dimensions: { ...d, ...recommend }, tags: tg, ...(cm.trim() ? { comment: cm.trim() } : {}), ...(np !== null ? { recommendNps: np } : {}), locale: lang.startsWith("ar") ? "ar" : "en" }, { onSuccess: setResult });
  };

  return (
    <Screen testID="fb-form" style={{ gap: 14 }} footer={<Button testID="fb-submit" title={send.isPending ? t("fb.form.sending") : r ? t("fb.form.update") : t("fb.form.submit")} loading={send.isPending} onPress={submit} />}>
      <Card style={{ gap: 6 }}>
        <Badge tone="ocean" label={t(`fb.type.${f.providerType}`)} testID="fb-type" />
        <T variant="title" accessibilityRole="header">{t("fb.form.title")}</T>
        <T muted testID="fb-provider">{name}</T>
      </Card>
      <Card style={{ gap: 8 }}>
        <T variant="h2" accessibilityRole="header">{t("fb.form.overallQ")}</T>
        <StarPicker value={o} onChange={setOverall} label={t("fb.form.overallQ")} testID="fb-overall" />
        <T weight="medium">{o ? t(`fb.form.stars.${o}`) : " "}</T>
        {tried && !o ? <T color={colors.danger} accessibilityRole="alert" testID="fb-need-overall">{t("fb.form.needOverall")}</T> : null}
      </Card>
      {details.length ? (
        <Card style={{ gap: 4 }}>
          <T variant="h2" accessibilityRole="header">{t("fb.form.detailsTitle")}</T>
          <T variant="caption" muted>{t("fb.form.detailsHint")}</T>
          {details.map((x) => (
            <View key={x.key} style={{ paddingVertical: 6, gap: 2 }} testID={`fb-dim-${x.key}`}>
              <T weight="medium">{labelOf(x, lang)}</T>
              <StarPicker size={24} value={d[x.key] ?? 0} onChange={(n) => setDims({ ...d, [x.key]: n })} label={labelOf(x, lang)} testID={`fb-dim-${x.key}-stars`} />
            </View>
          ))}
        </Card>
      ) : null}
      {f.config.tags.length ? (
        <Card style={{ gap: 8 }}>
          <T variant="h2" accessibilityRole="header">{t("fb.form.tagsTitle")}</T>
          <Row gap={8} style={{ flexWrap: "wrap" }}>
            {f.config.tags.map((x) => <Chip key={x.key} testID={`fb-tag-${x.key}`} label={labelOf(x, lang)} selected={tg.includes(x.key)} icon={tg.includes(x.key) ? "check" : undefined}
              onPress={() => setTags(tg.includes(x.key) ? tg.filter((k) => k !== x.key) : tg.length >= f.config.maxTags ? tg : [...tg, x.key])} />)}
          </Row>
        </Card>
      ) : null}
      <Card style={{ gap: 6 }}>
        <Field testID="fb-comment" label={`${t("fb.form.commentLabel")} (${t("fb.form.commentOptional")})`} value={cm} onChangeText={(v) => setComment(v.slice(0, f.config.maxComment))} multiline numberOfLines={5} placeholder={t("fb.form.commentPlaceholder")} style={{ minHeight: 110, textAlignVertical: "top" }} />
        <Row gap={6}><Icon name="lock" size={14} color={colors.muted} /><T variant="caption" muted style={{ flex: 1 }}>{t("fb.form.commentHint")}</T></Row>
      </Card>
      {f.askRecommend ? (
        <Card style={{ gap: 8 }} testID="fb-nps">
          <T variant="h2">{t("fb.form.recommendQ", { name })}</T>
          <View accessibilityRole="radiogroup" accessibilityLabel={t("fb.form.recommendQ", { name })} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, direction: "ltr" }}>
            {Array.from({ length: 11 }, (_, n) => <Chip key={n} testID={`fb-nps-${n}`} label={String(n)} selected={np === n} onPress={() => setNps(n)} />)}
          </View>
          <Row style={{ justifyContent: "space-between" }}><T variant="caption" muted>{t("fb.form.recommendLow")}</T><T variant="caption" muted>{t("fb.form.recommendHigh")}</T></Row>
        </Card>
      ) : null}
      {send.error ? <Banner tone="danger" body={t(errCode === "REVIEW_EDIT_WINDOW_CLOSED" ? "fb.form.closed" : errCode === "NOT_A_COMPLETED_SERVICE" ? "fb.form.notCompleted" : "fb.form.err.generic")} testID="fb-send-error" /> : null}
      <T variant="caption" muted>{t(invite ? "fb.form.privacyInvite" : "fb.form.privacy")}</T>
    </Screen>
  );
}
