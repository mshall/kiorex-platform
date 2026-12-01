import { useState } from "react";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { EmptyState, ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Banner, Button, Card, Row, Screen, Sheet, T } from "@/components/ui";
import { formatDay, formatDayLong, formatTime } from "@/lib/format";
import { bookingCancellable, referralBookable, referralDisplayState, useCancelImagingBooking, useImagingBookings, useImagingReferrals, type ImagingBooking, type ImagingReferral } from "@/modules/imaging/api";

const TONE = { ISSUED: "success", BOOKED: "ocean", CANCELLED: "danger", SUPERSEDED: "warning", EXPIRED: "muted", FULFILLED: "ocean" } as const;

function ReferralCard({ r }: { r: ImagingReferral }) {
  const { t, i18n } = useTranslation();
  const state = referralDisplayState(r);
  return (
    <Card testID="imaging-referral" style={{ gap: 8 }} accessibilityLabel={`${t(`imaging.modality.${r.modality}`, { defaultValue: r.modality })}. ${t(`imaging.state.${state}`)}`}>
      <Row style={{ justifyContent: "space-between" }}><Badge label={t(`imaging.state.${state}`)} tone={TONE[state]} testID="imaging-referral-state" />{r.priority !== "ROUTINE" ? <Badge tone={r.priority === "STAT" ? "danger" : "warning"} icon="alert" label={t(`imaging.priority.${r.priority}`, { defaultValue: r.priority })} /> : null}</Row>
      <T variant="h2">{t(`imaging.modality.${r.modality}`, { defaultValue: r.modality })}</T>
      <T variant="small" muted>{t("imaging.issuedOn", { date: formatDay(r.issuedAt, i18n.language) })} · {t("imaging.validUntil", { date: formatDayLong(r.validUntil, i18n.language) })}</T>
      {state === "SUPERSEDED" ? <T variant="small" muted>{t("imaging.supersededHint")}</T> : null}
      {state === "CANCELLED" ? <T variant="small" muted>{t("imaging.cancelledHint")}</T> : null}
      {referralBookable(r) ? <Button testID="imaging-book" small icon="calendarPlus" title={t("imaging.bookCta")} onPress={() => router.push({ pathname: "/imaging/book/[referralId]", params: { referralId: r.referralId, modality: r.modality } } as never)} /> : null}
    </Card>
  );
}

function BookingCard({ b, onCancel }: { b: ImagingBooking; onCancel: (b: ImagingBooking) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  return (
    <Card testID="imaging-booking" style={{ gap: 6 }}>
      <Row style={{ justifyContent: "space-between" }}><Badge label={t(`imaging.bstatus.${b.status}`, { defaultValue: b.status })} tone={b.status === "CANCELLED" ? "muted" : b.status === "COMPLETED" ? "ocean" : "success"} /><T variant="caption" muted>{t(`imaging.modality.${b.modality}`, { defaultValue: b.modality })}</T></Row>
      <T weight="semibold">{formatDayLong(b.slotStartsAt, lang)} · {formatTime(b.slotStartsAt, lang)}</T>
      {b.reportReleased ? <Badge tone="success" icon="file" label={t("imaging.reportReady")} testID="imaging-report-ready" /> : null}
      {bookingCancellable(b) ? <Button testID="imaging-cancel" small variant="secondary" title={t("imaging.cancelBooking")} onPress={() => onCancel(b)} /> : null}
    </Card>
  );
}

function Body() {
  const { t } = useTranslation();
  const refs = useImagingReferrals(); const bks = useImagingBookings(); const cancel = useCancelImagingBooking();
  const [target, setTarget] = useState<ImagingBooking | null>(null); const [msg, setMsg] = useState<string | null>(null);
  const off = (e: unknown) => e instanceof ApiError && e.isFeatureDisabled;
  const items = refs.data?.items ?? [];
  return (
    <>
      <Screen testID="imaging" style={{ gap: 12 }}>
        <T muted>{t("imaging.hint")}</T>
        <Banner tone="ink" body={t("imaging.referralOnly")} testID="imaging-referral-only" />
        {msg ? <Banner tone="warning" body={msg} testID="imaging-message" /> : null}
        <Button testID="imaging-open-results" variant="secondary" icon="file" title={t("imaging.myResults")} onPress={() => router.push("/imaging/results" as never)} />
        <T variant="h2" accessibilityRole="header">{t("imaging.referrals")}</T>
        {refs.isLoading ? <LoadingState /> : off(refs.error) ? <UnavailableState featureKey={(refs.error as ApiError).featureKey} scope={(refs.error as ApiError).details?.scope as string | undefined} /> : refs.error ? <ErrorState error={refs.error} onRetry={() => void refs.refetch()} /> : !items.length ? <EmptyState icon="scan" title={t("imaging.noReferrals")} hint={t("imaging.noReferralsHint")} /> : items.map((r) => <ReferralCard key={`${r.referralId}-${r.version}`} r={r} />)}
        <T variant="h2" accessibilityRole="header">{t("imaging.bookings")}</T>
        {bks.isLoading ? <LoadingState /> : bks.error ? (off(bks.error) ? <T muted>{t("unavailable.body")}</T> : <ErrorState error={bks.error} onRetry={() => void bks.refetch()} />) : !bks.data?.length ? <Card><T muted>{t("imaging.noBookings")}</T></Card> : bks.data.map((b) => <BookingCard key={b.id} b={b} onCancel={setTarget} />)}
      </Screen>
      <Sheet visible={!!target} onClose={() => setTarget(null)} title={t("imaging.cancelTitle")} testID="imaging-cancel-sheet"
        footer={<Row gap={10}><Button style={{ flex: 1 }} variant="secondary" title={t("appointment.keep")} onPress={() => setTarget(null)} /><Button testID="imaging-cancel-confirm" style={{ flex: 1 }} variant="danger" loading={cancel.isPending} title={t("imaging.cancelConfirm")} onPress={() => target && cancel.mutate(target.id, { onSuccess: () => { setTarget(null); setMsg(null); }, onError: () => { setTarget(null); setMsg(t("imaging.cancelFailed")); } })} /></Row>}>
        <T>{t("imaging.cancelBody")}</T>
      </Sheet>
    </>
  );
}
export default function ImagingScreen() { return <RequireAuth><Body /></RequireAuth>; }
