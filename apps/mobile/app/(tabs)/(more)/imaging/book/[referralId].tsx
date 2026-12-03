import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { EmptyState, ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Banner, Button, Card, Chip, Row, Screen, T } from "@/components/ui";
import { formatDay, formatTime } from "@/lib/format";
import { useBookImaging, useImagingFacilities, useImagingServices, useImagingSlots } from "@/modules/imaging/api";

const REFUSALS = ["REFERRAL_REQUIRED", "REFERRAL_NOT_FOUND", "REFERRAL_NOT_ISSUED", "REFERRAL_EXPIRED", "REFERRAL_MODALITY_MISMATCH", "REFERRAL_ALREADY_BOOKED", "SLOT_UNAVAILABLE", "MARKETPLACE_SWITCH_OFF", "IMAGING_UNAVAILABLE"];

/** Book an imaging service against a referral: centre, service, slot. No price and no payment (FD-R05); the centre is verified, the referral decides the modality. */
function Body() {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const router = useRouter();
  const { referralId = "", modality } = useLocalSearchParams<{ referralId: string; modality?: string }>();
  const [facilityId, setFacilityId] = useState<string>(); const [serviceId, setServiceId] = useState<string>(); const [slot, setSlot] = useState<string>(); const [msg, setMsg] = useState<string | null>(null);
  const fac = useImagingFacilities(modality); const svc = useImagingServices(facilityId, modality); const slots = useImagingSlots(facilityId, serviceId); const book = useBookImaging();
  const off = fac.error instanceof ApiError && fac.error.isFeatureDisabled;
  const submit = () => {
    if (!facilityId || !serviceId || !slot) return; setMsg(null);
    book.mutate({ facilityId, serviceId, slotStartsAt: slot, referralId }, { onSuccess: () => router.replace("/imaging" as never), onError: (e) => { const c = e instanceof ApiError ? e.code : ""; setMsg(REFUSALS.includes(c ?? "") ? t(`imaging.err.${c}`) : t("imaging.bookFailed")); if (c === "SLOT_UNAVAILABLE") { setSlot(undefined); void slots.refetch(); } } });
  };
  return (
    <Screen testID="imaging-book" style={{ gap: 12 }} footer={<Button testID="imaging-confirm" icon="check" disabled={!slot} loading={book.isPending} title={t("imaging.confirmBooking")} onPress={submit} />}>
      <Banner tone="ink" body={t("imaging.noPaymentNote")} />
      {msg ? <Banner tone="warning" body={msg} testID="imaging-book-error" /> : null}
      <T variant="h2" accessibilityRole="header">{t("imaging.pickCentre")}</T>
      {fac.isLoading ? <LoadingState /> : off ? <UnavailableState featureKey={(fac.error as ApiError).featureKey} scope={(fac.error as ApiError).details?.scope as string | undefined} /> : fac.error ? <ErrorState error={fac.error} onRetry={() => void fac.refetch()} /> : !fac.data?.items.length ? <EmptyState icon="pin" title={t("imaging.noCentres")} /> : (
        <Row style={{ flexWrap: "wrap" }}>{fac.data.items.map((f) => <Chip key={f.facilityId} testID="imaging-centre" selected={facilityId === f.facilityId} icon="pin" label={`${lang.startsWith("ar") ? f.nameAr ?? f.name : f.name}${f.area ? ` · ${f.area}` : ""}`} onPress={() => { setFacilityId(f.facilityId); setServiceId(undefined); setSlot(undefined); }} />)}</Row>)}
      {facilityId ? (<>
        <T variant="h2" accessibilityRole="header">{t("imaging.pickService")}</T>
        {svc.isLoading ? <LoadingState /> : svc.error ? <ErrorState error={svc.error} onRetry={() => void svc.refetch()} /> : !svc.data?.items.length ? <Card><T muted>{t("imaging.noServices")}</T></Card> : <Row style={{ flexWrap: "wrap" }}>{svc.data.items.map((s) => <Chip key={s.serviceId} testID="imaging-service" selected={serviceId === s.serviceId} label={lang.startsWith("ar") ? s.nameAr ?? s.nameEn : s.nameEn} onPress={() => { setServiceId(s.serviceId); setSlot(undefined); }} />)}</Row>}
      </>) : null}
      {serviceId ? (<>
        <T variant="h2" accessibilityRole="header">{t("imaging.pickSlot")}</T>
        {slots.isLoading ? <LoadingState /> : slots.error ? <ErrorState error={slots.error} onRetry={() => void slots.refetch()} /> : !slots.data?.slots.length ? <Card><T muted>{t("imaging.noSlots")}</T></Card> : <Row style={{ flexWrap: "wrap" }}>{slots.data.slots.slice(0, 40).map((s) => <Chip key={s.startsAt} testID="imaging-slot" selected={slot === s.startsAt} label={`${formatDay(s.startsAt, lang)} · ${formatTime(s.startsAt, lang)}`} onPress={() => setSlot(s.startsAt)} />)}</Row>}
      </>) : null}
    </Screen>
  );
}
export default function ImagingBookScreen() { return <RequireAuth><Body /></RequireAuth>; }
