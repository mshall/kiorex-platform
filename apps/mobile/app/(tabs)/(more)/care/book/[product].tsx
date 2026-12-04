import { useMemo, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { FamilySwitcher } from "@/components/FamilySwitcher";
import { LoadingState } from "@/components/states";
import { SlotButton } from "@/components/bits";
import { Badge, Banner, Button, Card, Chip, Row, Screen, T } from "@/components/ui";
import { usePatient } from "@/hooks/usePatient";
import { useCountdown } from "@/hooks/useCountdown";
import { formatCountdown, formatDay, formatDayLong, formatMoney, formatTime } from "@/lib/format";
import { CARE_PRODUCTS, loc, newRequestKey, toPickerDays, useCareProviders, useCareServices, useCareSlots, useConfirmCare, useHoldCare, useReleaseCare, type CareBooking, type CareProduct } from "@/modules/care/api";
import { CareError } from "@/modules/care/CareParts";
import type { Slot } from "@/api/types";

function Held({ b, onDone, onRelease }: { b: CareBooking; onDone: (b: CareBooking) => void; onRelease: () => void }) {
  const { t, i18n } = useTranslation();
  const { remainingMs, expired } = useCountdown(b.holdExpiresAt);
  const confirm = useConfirmCare();
  const release = useReleaseCare();
  return (
    <Card testID="care-held" style={{ gap: 10 }}>
      <Banner tone="ink" title={t("care.book.heldTitle")} body={t("care.book.heldBody")} />
      {remainingMs !== null ? <T variant="display" testID="hold-countdown" accessibilityLabel={t("care.book.heldTitle")}>{formatCountdown(remainingMs)}</T> : null}
      <T weight="semibold">{b.serviceName} · {b.providerName}</T>
      <T>{formatDayLong(b.startsAt, i18n.language)} · {formatTime(b.startsAt, i18n.language)}</T>
      {b.deposit ? <T variant="small" testID="care-deposit-note">{t("care.book.depositNote", { amount: formatMoney(b.deposit.amountMinor / 100, i18n.language) })}</T> : null}
      <CareError error={confirm.error} />
      {expired ? <Banner tone="danger" body={t("care.errors.EXPIRED")} /> : null}
      <Button testID="care-confirm" title={t("care.book.confirm")} loading={confirm.isPending} disabled={expired} onPress={() => confirm.mutate(b.id, { onSuccess: onDone })} />
      <Button testID="care-release" variant="secondary" title={t("care.book.release")} loading={release.isPending} onPress={() => release.mutate(b.id, { onSuccess: onRelease })} />
    </Card>
  );
}

function Body({ product }: { product: CareProduct }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const router = useRouter();
  const { selected } = usePatient();
  const providers = useCareProviders(product);
  const [picked, setPicked] = useState<string | null>(null);
  const providerId = picked ?? (providers.data?.length === 1 ? providers.data[0]!.providerId : null);
  const services = useCareServices(providerId);
  const [serviceRef, setServiceRef] = useState<string | null>(null);
  const slots = useCareSlots(providerId, serviceRef);
  const days = useMemo(() => toPickerDays(slots.data), [slots.data]);
  const [day, setDay] = useState<string | null>(null);
  const shownDay = days.some(([k]) => k === day) ? day : days[0]?.[0] ?? null;
  const [slot, setSlot] = useState<Slot | null>(null);
  const [key, setKey] = useState(newRequestKey);
  const hold = useHoldCare();
  const [held, setHeld] = useState<CareBooking | null>(null);
  const [done, setDone] = useState<CareBooking | null>(null);
  const restart = () => { setHeld(null); setDone(null); setSlot(null); setKey(newRequestKey()); hold.reset(); };
  if (done) return (
    <Screen testID="care-confirmed" style={{ gap: 12 }}>
      <T variant="h2" accessibilityRole="header">{t("care.book.confirmedTitle")}</T>
      <T>{t("care.book.confirmedBody", { provider: done.providerName, when: `${formatDayLong(done.startsAt, lang)} ${formatTime(done.startsAt, lang)}` })}</T>
      {done.deposit ? <T variant="small">{t("care.book.depositNote", { amount: formatMoney(done.deposit.amountMinor / 100, lang) })}</T> : null}
      <Button title={t("care.book.toCare")} onPress={() => router.replace("/care" as never)} />
      <Button variant="secondary" title={t("care.book.again")} onPress={restart} />
    </Screen>
  );
  if (held) return <Screen testID="care-book" style={{ gap: 12 }}><Held b={held} onDone={(b) => { setDone(b); setHeld(null); }} onRelease={restart} /></Screen>;
  return (
    <Screen testID="care-book" style={{ gap: 12 }}>
      <T muted>{t(`care.productHint.${product}`)}</T>
      <Row gap={8}><T variant="small" muted>{t("care.book.for")}</T></Row>
      <FamilySwitcher />
      <Card style={{ gap: 8 }}>
        <T variant="h2" accessibilityRole="header">{t("care.book.pickProvider")}</T>
        {providers.isLoading ? <LoadingState /> : providers.error ? <CareError error={providers.error} /> : !providers.data?.length ? <T muted testID="care-no-providers">{t("care.book.noProviders")}</T>
          : providers.data.map((p) => <Chip key={p.providerId} testID="care-provider" selected={p.providerId === providerId} label={`${loc(lang, p.name, p.nameAr)}${p.area ? ` · ${loc(lang, p.area, p.areaAr)}` : ""}`} onPress={() => { setPicked(p.providerId); setServiceRef(null); setSlot(null); }} />)}
      </Card>
      {providerId ? <Card style={{ gap: 8 }}>
        <T variant="h2" accessibilityRole="header">{t("care.book.pickService")}</T>
        {services.isLoading ? <LoadingState /> : services.error ? <CareError error={services.error} /> : services.data?.map((s) => (
          <Card key={s.serviceRef} testID="care-service" onPress={() => { setServiceRef(s.serviceRef); setSlot(null); setKey(newRequestKey()); }} accessibilityLabel={loc(lang, s.name, s.nameAr)} style={{ gap: 4 }}>
            <Row style={{ justifyContent: "space-between", flexWrap: "wrap" }}><T weight="semibold" style={{ flexShrink: 1 }}>{loc(lang, s.name, s.nameAr)}</T>{s.serviceRef === serviceRef ? <Badge label="✓" tone="success" /> : null}</Row>
            <T variant="small" muted>{t(s.atHome ? "care.book.atHome" : "care.book.atCentre")} · {t("care.book.minutes", { n: s.durationMinutes })}{s.depositMinor ? ` · ${t("care.book.deposit", { amount: formatMoney(s.depositMinor / 100, lang) })}` : ""}</T>
            <T variant="small">{s.priceMinor === null ? t("care.book.priceOnAsk") : t("care.book.price", { amount: formatMoney(s.priceMinor / 100, lang) })}</T>
          </Card>
        ))}
      </Card> : null}
      {serviceRef ? <Card style={{ gap: 8 }}>
        <T variant="h2" accessibilityRole="header">{t("care.book.pickTime")}</T>
        {slots.isLoading ? <LoadingState /> : slots.error ? <CareError error={slots.error} /> : !days.length ? <T muted testID="care-no-times">{t("care.book.noTimes")}</T> : (
          <>
            <Row gap={8} style={{ flexWrap: "wrap" }}>{days.slice(0, 14).map(([k, list]) => <Chip key={k} testID={`care-day-${k}`} selected={k === shownDay} label={formatDay(list[0]!.startsAt, lang)} onPress={() => setDay(k)} />)}</Row>
            <Row gap={8} style={{ flexWrap: "wrap" }}>{(days.find(([k]) => k === shownDay)?.[1] ?? []).map((s) => <SlotButton key={s.startsAt} slot={s} selected={slot?.startsAt === s.startsAt} onPress={() => { setSlot(s); setKey(newRequestKey()); hold.reset(); }} />)}</Row>
          </>
        )}
        <CareError error={hold.error} testID="care-hold-error" />
        <Button testID="care-hold" title={t("care.book.hold")} loading={hold.isPending} disabled={!slot}
          onPress={() => slot && hold.mutate({ providerId: providerId!, serviceRef, startsAt: slot.startsAt, endsAt: slot.endsAt, ...(selected?.dependantId ? { dependantId: selected.dependantId } : {}), key }, { onSuccess: (b) => { if (b.status === "HELD") setHeld(b); else if (b.status === "CONFIRMED") setDone(b); }, onError: () => { setSlot(null); void slots.refetch(); } })} />
      </Card> : null}
    </Screen>
  );
}
export default function CareBookScreen() {
  const { product } = useLocalSearchParams<{ product: string }>();
  const p = CARE_PRODUCTS.find((x) => x === product);
  return <RequireAuth>{p ? <Body product={p} /> : <Screen><T>404</T></Screen>}</RequireAuth>;
}
