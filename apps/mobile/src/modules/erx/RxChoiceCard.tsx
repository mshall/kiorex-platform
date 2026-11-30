import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { ErrorState, LoadingState } from "@/components/states";
import { Badge, Banner, Button, Card, Row, Sheet, T } from "@/components/ui";
import { DATA_SHARED_CODES, choiceErrorKey, useChoosePharmacy, useRxChoice, type EligiblePharmacy } from "./api";

/** Pharmacy choice for an issued prescription (eRx P2-5). The patient picks, sees exactly what is shared, and confirms; changing is allowed only while nothing was dispensed. */
export function RxChoiceCard({ recordId }: { recordId: string }) {
  const { t } = useTranslation();
  const q = useRxChoice(recordId); const choose = useChoosePharmacy(recordId);
  const [pick, setPick] = useState<EligiblePharmacy | null>(null); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (q.error instanceof ApiError && (q.error.isFeatureDisabled || q.error.status === 409 || q.error.status === 404)) return null; // flag OFF or not routable: the card simply is not there
  if (q.isLoading) return <Card><LoadingState /></Card>;
  if (q.error || !q.data) return <Card><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Card>;
  const v = q.data; const active = v.prescription.state === "ACTIVE";
  if (!active) return null; // cancelled or replaced: the record banner says so; no hand-off or choice is shown for a withdrawn prescription
  const confirm = () => {
    if (!pick) return;
    choose.mutate({ partnerId: pick.partnerId, pharmacyId: pick.id }, {
      onSuccess: (r) => { setPick(null); setMsg({ ok: true, text: r.unchanged ? t("rx.choice.same") : r.previousNotified ? `${t("rx.choice.done")} ${t("rx.choice.notified")}` : t("rx.choice.done") }); },
      onError: (e) => { setPick(null); setMsg({ ok: false, text: t(`rx.choice.err.${choiceErrorKey(e instanceof ApiError ? e.code : null)}`) }); },
    });
  };
  return (
    <>
      <Card testID="rx-choice" style={{ gap: 10 }}>
        <T variant="h2" accessibilityRole="header">{t("rx.choice.title")}</T>
        {msg ? <Banner tone={msg.ok ? "success" : "warning"} body={msg.text} testID="rx-choice-message" /> : null}
        {v.chosen ? (
          <View style={{ gap: 6 }}>
            <T weight="semibold" testID="rx-choice-chosen">{v.chosen.name ? t("rx.choice.chosen", { name: v.chosen.name }) : t("rx.choice.chosenNoName")}</T>
            <Badge testID="rx-choice-handoff" tone={v.chosen.handoff === "DELIVERED" ? "success" : v.chosen.handoff === "PROBLEM" ? "danger" : "ocean"} label={t(`rx.choice.handoff.${v.chosen.handoff}`)} />
          </View>
        ) : <T variant="small" muted>{active ? t("rx.choice.intro") : t("rx.choice.none")}</T>}
        {v.changeBlocked && v.changeBlocked !== "RX_NOT_ACTIVE" && v.chosen ? <T variant="small" muted testID="rx-choice-blocked">{t(`rx.choice.blocked.${v.changeBlocked}`)}</T> : null}
        {active && (!v.chosen || v.canChange) ? (
          v.eligibleUnavailable ? <T variant="small" muted>{t("rx.choice.unavailable")}</T> : !v.eligible.length ? <T variant="small" muted>{t("rx.choice.noneEligible")}</T> : (
            <View style={{ gap: 8 }}>
              {v.eligible.filter((p) => !(v.chosen && p.partnerId === v.chosen.partnerId && p.id === v.chosen.pharmacyId) && !v.withdrawnPartnerIds.includes(p.partnerId)).map((p) => (
                <Button key={`${p.partnerId}-${p.id}`} testID="rx-choice-option" variant="secondary" icon="pill" title={`${p.name} · ${[p.pickup ? t("rx.choice.pickup") : null, p.deliveryEnabled ? t("rx.choice.delivery") : null].filter(Boolean).join(" / ")}`} onPress={() => { setMsg(null); setPick(p); }} />))}
            </View>)
        ) : null}
      </Card>
      <Sheet visible={!!pick} onClose={() => setPick(null)} title={t("rx.choice.shareTitle")} testID="rx-share-sheet"
        footer={<Row gap={10}><Button style={{ flex: 1 }} variant="secondary" title={t("common.cancel")} onPress={() => setPick(null)} /><Button testID="rx-share-confirm" style={{ flex: 1 }} loading={choose.isPending} title={t("rx.choice.shareConfirm")} onPress={confirm} /></Row>}>
        <View style={{ gap: 8 }}>
          <T>{t("rx.choice.shareIntro", { name: pick?.name ?? "" })}</T>
          {(v.dataShared?.length ? v.dataShared : [...DATA_SHARED_CODES]).map((c) => <Row key={c} gap={8}><T muted>•</T><T style={{ flex: 1 }}>{t(`rx.choice.shared.${c}`, { defaultValue: c })}</T></Row>)}
          <T variant="small" muted>{t("rx.choice.shareNote")}</T>
        </View>
      </Sheet>
    </>
  );
}
