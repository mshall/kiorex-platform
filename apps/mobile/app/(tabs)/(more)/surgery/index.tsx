import { useState } from "react";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { Badge, Button, Card, Chip, Row, Screen, T } from "@/components/ui";
import { useMarketGate } from "@/components/feature";
import { money, named, SC, useGet, type Combination, type Procedure, type SurgeryRequest } from "@/modules/surgery/api";
import { Rows, useConfirmedAct } from "@/modules/surgery/ui";

function Body() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const router = useRouter();
  const { market } = useMarketGate();
  const [procedureId, setProcedure] = useState("");
  const { run, busy } = useConfirmedAct();
  const procedures = useGet<Procedure[]>(`${SC}/procedures?market=${market}`);
  const combos = useGet<{ combinations: Combination[] }>(procedureId ? `${SC}/discovery/procedures/${encodeURIComponent(procedureId)}?market=${market}` : null);
  const mine = useGet<SurgeryRequest[]>(`${SC}/discovery/bookings`);
  return (
    <Screen testID="surgery" style={{ gap: 12 }}>
      <T muted>{t("surgery.hint")}</T>
      <Button testID="surgery-offers" variant="secondary" title={t("surgery.travelOffers")} onPress={() => router.push("/surgery/offers" as never)} />
      <T variant="h2" accessibilityRole="header">{t("surgery.chooseProcedure")}</T>
      <Rows q={procedures} empty={t("surgery.noProcedures")} render={(p) => (
        <Chip key={p.procedureId} testID={`procedure-${p.procedureId}`} label={named(p, lang)} selected={procedureId === p.procedureId} onPress={() => setProcedure(p.procedureId)} />
      )} />
      {procedureId && combos.data ? (combos.data.combinations.length === 0 ? <T muted>{t("surgery.noCombinations")}</T> : combos.data.combinations.map((c) => (
        <Card key={`${c.practitioner.id}-${c.facility.id}`} testID={`combo-${c.practitioner.id}-${c.facility.id}`} style={{ gap: 6 }}>
          <T weight="semibold">{named(c.practitioner, lang)}</T>
          <T muted>{named(c.facility, lang)}</T>
          <T variant="small">{c.indicativePrice ? t("surgery.indicative", { from: money(c.indicativePrice.fromMinor, c.indicativePrice.currency, lang), to: money(c.indicativePrice.toMinor, c.indicativePrice.currency, lang) }) : t("surgery.noPrice")}</T>
          <Button small testID={`ask-${c.practitioner.id}`} title={t("surgery.ask")} disabled={busy}
            onPress={() => run({ title: t("surgery.ask"), body: t("surgery.askConfirm", { surgeon: named(c.practitioner, lang), facility: named(c.facility, lang) }) }, { path: `${SC}/discovery/bookings`, body: { practitionerId: c.practitioner.id, facilityId: c.facility.id, procedureId, market, preferredLanguage: lang.startsWith("ar") ? "ar" : "en" } })} />
        </Card>
      ))) : null}
      <T variant="h2" accessibilityRole="header">{t("surgery.myRequests")}</T>
      <Rows q={mine} empty={t("surgery.noRequests")} render={(r) => (
        <Card key={r.id} testID={`request-${r.id}`} onPress={() => router.push(`/surgery/case/${r.caseId}` as never)} accessibilityLabel={named(r.practitioner, lang)} style={{ gap: 6 }}>
          <Row style={{ justifyContent: "space-between" }}><T weight="semibold" style={{ flex: 1 }}>{named(r.practitioner, lang)}</T><Badge label={t(`surgery.status.${r.status}`, { defaultValue: r.status })} /></Row>
          <T muted>{named(r.facility, lang)}</T>
        </Card>
      )} />
      <T variant="caption" muted>{t("surgery.notConfirmed")}</T>
    </Screen>
  );
}
export default function Surgery() { return <RequireAuth><Body /></RequireAuth>; }
