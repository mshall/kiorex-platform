import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { LoadingState } from "@/components/states";
import { Badge, Banner, Button, Card, Chip, Field, Row, Screen, T } from "@/components/ui";
import { formatDay, formatDayLong, formatMoney, formatTime } from "@/lib/format";
import { cleanPhone, E164, loc, useAcceptFamily, useEndFamily, useFamilyGrants, useFamilyView, useInviteFamily } from "@/modules/care/api";
import { CareError } from "@/modules/care/CareParts";

const DAYS = [30, 90, 180, 365];

function View_({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const v = useFamilyView(id);
  if (v.isLoading) return <LoadingState />;
  if (v.error || !v.data) return <CareError error={v.error} />;
  return (
    <Card testID="care-family-view" style={{ gap: 8 }}>
      <T variant="h2" accessibilityRole="header">{t("care.family.viewTitle", { name: loc(lang, v.data.owner.name ?? "", v.data.owner.nameAr) })}</T>
      {v.data.items.map((p) => p.unavailable ? <T key={p.providerId} muted>{t("care.unavailable", { provider: p.providerName })}</T> : (
        <Card key={p.providerId} style={{ gap: 6 }}>
          <T variant="small" muted>{p.providerName}</T>
          <T weight="semibold">{t("care.family.schedule")}</T>
          {(p.schedule ?? []).length ? p.schedule!.map((s) => <T key={s.ref} variant="small" testID="care-fv-visit">{formatDayLong(s.startsAt, lang)} · {formatTime(s.startsAt, lang)}</T>) : <T variant="small" muted>{t("care.family.nothing")}</T>}
          {p.carePlan ? <><T weight="semibold">{t("care.family.carePlan")}</T><T variant="small">{loc(lang, p.carePlan.title, p.carePlan.titleAr)}</T>{(lang.startsWith("ar") && p.carePlan.goalsAr?.length ? p.carePlan.goalsAr : p.carePlan.goals).map((g) => <T key={g} variant="small">• {g}</T>)}</> : null}
          <T weight="semibold">{t("care.family.summaries")}</T>
          {(p.visitSummaries ?? []).length ? p.visitSummaries!.map((s) => <T key={s.ref} variant="small">{formatDay(s.at, lang)}: {loc(lang, s.summary, s.summaryAr)}</T>) : <T variant="small" muted>{t("care.family.nothing")}</T>}
          <T weight="semibold">{t("care.family.invoices")}</T>
          {(p.invoices ?? []).length ? p.invoices!.map((i) => <T key={i.invoiceRef} variant="small" testID="care-fv-invoice">{t("care.family.balance", { amount: formatMoney(i.balanceMinor / 100, lang) })}</T>) : <T variant="small" muted>{t("care.family.nothing")}</T>}
        </Card>
      ))}
    </Card>
  );
}

function Body() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const grants = useFamilyGrants();
  const invite = useInviteFamily();
  const accept = useAcceptFamily();
  const end = useEndFamily();
  const [phone, setPhone] = useState("");
  const [days, setDays] = useState(90);
  const [viewing, setViewing] = useState<string | null>(null);
  return (
    <Screen testID="care-family" style={{ gap: 12 }}>
      <T muted>{t("care.family.hint")}</T>
      <Card style={{ gap: 8 }}>
        <T variant="h2" accessibilityRole="header">{t("care.family.invite")}</T>
        <Field testID="care-family-phone" label={t("care.family.phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
        <T variant="caption" muted>{t("care.family.phoneHint")}</T>
        <T weight="semibold">{t("care.family.days")}</T>
        <Row gap={8} style={{ flexWrap: "wrap" }}>{DAYS.map((n) => <Chip key={n} label={t("care.family.daysOption", { n })} selected={days === n} onPress={() => setDays(n)} />)}</Row>
        <T variant="caption" muted>{t("care.family.consent")}</T>
        {invite.isSuccess ? <Banner tone="success" testID="care-family-invited" body={t("care.family.invited", { phone: invite.data.memberPhoneMasked })} /> : null}
        <CareError error={invite.error} />
        <Button testID="care-family-send" title={t("care.family.send")} loading={invite.isPending} disabled={!E164.test(cleanPhone(phone))} onPress={() => invite.mutate({ phone, days }, { onSuccess: () => setPhone("") })} />
      </Card>
      {grants.isLoading ? <LoadingState /> : grants.error ? <CareError error={grants.error} /> : (
        <>
          <Card style={{ gap: 8 }}>
            <T variant="h2" accessibilityRole="header">{t("care.family.given")}</T>
            {!grants.data?.given.length ? <T muted>{t("care.family.noneGiven")}</T> : grants.data.given.map((g) => (
              <Row key={g.id} testID="care-family-given-row" gap={8} style={{ flexWrap: "wrap" }}>
                <T style={{ flexShrink: 1 }}>{g.memberPhoneMasked}</T><Badge label={t(g.status === "ACTIVE" ? "care.family.active" : "care.family.pending")} tone={g.status === "ACTIVE" ? "success" : "warning"} />
                <T variant="caption" muted>{t("care.family.until", { date: formatDay(g.expiresAt, lang) })}</T>
                <Button small variant="secondary" testID="care-family-revoke" title={t("care.family.revoke")} loading={end.isPending} onPress={() => end.mutate(g.id)} />
              </Row>
            ))}
          </Card>
          <Card style={{ gap: 8 }}>
            <T variant="h2" accessibilityRole="header">{t("care.family.received")}</T>
            {!grants.data?.received.length ? <T muted>{t("care.family.noneReceived")}</T> : grants.data.received.map((g) => (
              <Row key={g.id} testID="care-family-received-row" gap={8} style={{ flexWrap: "wrap" }}>
                <T weight="semibold" style={{ flexShrink: 1 }}>{loc(lang, g.ownerName ?? "", g.ownerNameAr)}</T><Badge label={t(g.status === "ACTIVE" ? "care.family.active" : "care.family.pending")} tone={g.status === "ACTIVE" ? "success" : "warning"} />
                {g.status === "PENDING" ? <Button small testID="care-family-accept" title={t("care.family.accept")} loading={accept.isPending} onPress={() => accept.mutate(g.id)} /> : <Button small testID="care-family-view-open" title={t("care.family.view")} onPress={() => setViewing(g.id)} />}
                <Button small variant="secondary" testID="care-family-leave" title={t("care.family.leave")} onPress={() => { end.mutate(g.id); if (viewing === g.id) setViewing(null); }} />
              </Row>
            ))}
          </Card>
          {viewing ? <View_ id={viewing} /> : null}
        </>
      )}
    </Screen>
  );
}
export default function CareFamilyScreen() { return <RequireAuth><Body /></RequireAuth>; }
