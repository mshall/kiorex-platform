import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CalendarCheck2, ChevronRight, House, MapPin, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardSkeleton } from "@/components/states";
import { FamilySwitcher } from "@/components/FamilySwitcher";
import { HoldRing } from "@/components/HoldRing";
import { SlotPicker } from "@/components/SlotPicker";
import { PageHeader, StatusBanner, StatusChip, Stepper } from "@/components/kit";
import { CareError, PRODUCT_ICON } from "@/components/care/CareBits";
import { CARE_PRODUCTS, loc, newRequestKey, toPickerDays, useCareBookings, useCareProviders, useCareServices, useCareSlots, useConfirmCare, useHoldCare, useReleaseCare, type CareBooking, type CareProduct, type CareService } from "@/api/care";
import type { Slot } from "@/api/types";
import { ApiError } from "@/api/errors";
import { useCountdown } from "@/hooks/useCountdown";
import { usePatient } from "@/hooks/usePatient";
import { formatDayLong, formatMinor, formatTime } from "@/lib/format";
import NotFoundPage from "./NotFoundPage";

/** `/care/book/:product`: provider, service, a time from the provider's calendar, a held time with a countdown, then confirm. `?booking=` resumes a held time. */
export default function CareBookPage() {
  const { product: raw } = useParams();
  const product = CARE_PRODUCTS.find((p) => p === raw) as CareProduct | undefined;
  if (!product) return <NotFoundPage />;
  return <Book product={product} />;
}

function ServiceRow({ s, on, onPick }: { s: CareService; on: boolean; onPick: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} data-testid="care-service"
      className={`flex w-full flex-wrap items-center gap-3 rounded-xl border p-4 text-start transition-colors ${on ? "border-primary bg-accent" : "hover:border-primary"}`}>
      <span className="text-primary" aria-hidden="true">{s.atHome ? <House className="h-5 w-5" /> : <MapPin className="h-5 w-5" />}</span>
      <span className="min-w-0 flex-1"><span className="block font-medium"><bdi>{loc(lang, s.name, s.nameAr)}</bdi></span>
        <span className="block text-xs text-muted-foreground">{t(s.atHome ? "care.book.atHome" : "care.book.atCentre")} · {t("care.book.minutes", { n: s.durationMinutes })}{s.depositMinor ? <> · {t("care.book.deposit", { amount: formatMinor(s.depositMinor, lang, s.currency) })}</> : null}</span></span>
      <span className="kx-label-num text-sm font-semibold">{s.priceMinor === null ? t("care.book.priceOnAsk") : t("care.book.price", { amount: formatMinor(s.priceMinor, lang, s.currency) })}</span>
    </button>
  );
}

function Held({ b, onDone, onRelease }: { b: CareBooking; onDone: (b: CareBooking) => void; onRelease: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { remainingMs, expired } = useCountdown(b.holdExpiresAt);
  const confirm = useConfirmCare();
  const release = useReleaseCare();
  return (
    <div className="space-y-4" data-testid="care-held">
      <StatusBanner tone="info" icon={<CalendarCheck2 />} title={t("care.book.heldTitle")}><p>{t("care.book.heldBody")}</p></StatusBanner>
      {remainingMs !== null && <HoldRing remainingMs={remainingMs} />}
      <p className="font-medium"><bdi>{b.serviceName}</bdi> · <bdi>{b.providerName}</bdi></p>
      <p className="text-sm">{formatDayLong(b.startsAt, lang)} · <span className="kx-label-num" dir="ltr">{formatTime(b.startsAt, lang)}</span></p>
      {b.deposit && <p className="rounded-lg bg-muted/60 p-3 text-sm" data-testid="care-deposit-note">{t("care.book.depositNote", { amount: formatMinor(b.deposit.amountMinor, lang, b.deposit.currency) })}</p>}
      <CareError error={confirm.error} />
      {expired && !confirm.error && <CareError error={new ApiError(409, "HOLD_EXPIRED", "")} />}
      <div className="flex flex-wrap gap-2">
        <Button size="lg" disabled={confirm.isPending || expired} onClick={() => confirm.mutate(b.id, { onSuccess: onDone })} data-testid="care-confirm">{t("care.book.confirm")}</Button>
        <Button size="lg" variant="outline" disabled={release.isPending} onClick={() => release.mutate(b.id, { onSuccess: onRelease })} data-testid="care-release">{t("care.book.release")}</Button>
      </div>
    </div>
  );
}

/** A step that replaces the form (held time, booked) takes the focus and comes into view, so keyboard and screen-reader users land on it. */
const focusIn = (el: HTMLElement | null) => { if (el) { el.scrollIntoView?.({ block: "start", behavior: "smooth" }); el.focus({ preventScroll: true }); } };

function Book({ product }: { product: CareProduct }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { dependantId } = usePatient();
  const [params, setParams] = useSearchParams();
  const providers = useCareProviders(product);
  const [pickedProvider, setProviderId] = useState<string | null>(null);
  const services = useCareServices(pickedProvider ?? (providers.data?.length === 1 ? providers.data[0]!.providerId : null));
  const [serviceRef, setServiceRef] = useState<string | null>(null);
  const slots = useCareSlots(pickedProvider ?? (providers.data?.length === 1 ? providers.data[0]!.providerId : null), serviceRef);
  const days = useMemo(() => toPickerDays(slots.data), [slots.data]);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [key, setKey] = useState(newRequestKey);
  const hold = useHoldCare();
  const mine = useCareBookings(!!params.get("booking"));
  const [held, setHeld] = useState<CareBooking | null>(null);
  const [done, setDone] = useState<CareBooking | null>(null);

  // derived, not effects: a held time resumed from ?booking=, the only provider pre-selected, the first day with times shown
  const resumeId = params.get("booking");
  const resumed = resumeId ? mine.data?.find((x) => x.id === resumeId && x.status === "HELD") ?? null : null;
  const current = held ?? resumed;
  const providerId = pickedProvider ?? (providers.data?.length === 1 ? providers.data[0]!.providerId : null);
  const shownDay = days.some(([k]) => k === day) ? day : days[0]?.[0] ?? null;

  const provider = providers.data?.find((p) => p.providerId === providerId);
  const step = done ? 3 : current ? 3 : slot ? 2 : serviceRef ? 2 : providerId ? 1 : 0;
  const steps = [t("care.book.steps.provider"), t("care.book.steps.service"), t("care.book.steps.time"), t("care.book.steps.confirm")];
  const restart = () => { setHeld(null); setDone(null); setSlot(null); setKey(newRequestKey()); hold.reset(); if (params.get("booking")) setParams({}); };

  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="care-book">
      <PageHeader title={`${t("care.book.title")}: ${t(`care.product.${product}`)}`} hint={t(`care.productHint.${product}`)} icon={PRODUCT_ICON[product]} />
      <Stepper steps={steps} current={step} label={t("care.book.title")} />
      {!current && !done && <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-muted-foreground">{t("care.book.for")}</span><FamilySwitcher /></div>}

      {done ? (
        <section ref={focusIn} tabIndex={-1} className="kx-card space-y-4 p-6 text-center outline-none" data-testid="care-confirmed" aria-live="polite">
          <PartyPopper className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
          <h2 className="text-xl">{t("care.book.confirmedTitle")}</h2>
          <p>{t("care.book.confirmedBody", { provider: done.providerName, when: `${formatDayLong(done.startsAt, lang)} ${formatTime(done.startsAt, lang)}` })}</p>
          {done.deposit && <p className="rounded-lg bg-muted/60 p-3 text-sm">{t("care.book.depositNote", { amount: formatMinor(done.deposit.amountMinor, lang, done.deposit.currency) })}</p>}
          <div className="flex flex-wrap justify-center gap-2"><Button asChild><Link to="/care">{t("care.book.toCare")}</Link></Button><Button variant="outline" onClick={restart}>{t("care.book.again")}</Button></div>
        </section>
      ) : current ? (
        <section ref={focusIn} tabIndex={-1} className="kx-card p-5 outline-none"><Held b={current} onDone={(b) => { setDone(b); setHeld(null); }} onRelease={restart} /></section>
      ) : (
        <>
          <section className="kx-card space-y-3 p-5" aria-labelledby="care-provider-h">
            <h2 id="care-provider-h" className="text-lg">{t("care.book.pickProvider")}</h2>
            {providers.isLoading ? <CardSkeleton rows={1} /> : providers.error ? <CareError error={providers.error} /> : !providers.data?.length ? <p className="text-sm text-muted-foreground" data-testid="care-no-providers">{t("care.book.noProviders")}</p> : (
              <div role="radiogroup" aria-labelledby="care-provider-h" className="space-y-2">
                {providers.data.map((p) => (
                  <button key={p.providerId} type="button" role="radio" aria-checked={p.providerId === providerId} onClick={() => { setProviderId(p.providerId); setServiceRef(null); setSlot(null); }} data-testid="care-provider"
                    className={`flex w-full items-center gap-3 rounded-xl border p-4 text-start transition-colors ${p.providerId === providerId ? "border-primary bg-accent" : "hover:border-primary"}`}>
                    <span className="min-w-0 flex-1"><span className="block font-medium"><bdi>{loc(lang, p.name, p.nameAr)}</bdi></span>{p.area && <span className="block text-xs text-muted-foreground"><bdi>{loc(lang, p.area, p.areaAr)}</bdi></span>}</span>
                    {p.homeVisits && <StatusChip tone="info">{t("care.book.homeVisits")}</StatusChip>}
                    <ChevronRight className="rtl-flip h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </section>
          {providerId && (
            <section className="kx-card space-y-3 p-5" aria-labelledby="care-service-h">
              <h2 id="care-service-h" className="text-lg">{t("care.book.pickService")}</h2>
              {services.isLoading ? <CardSkeleton rows={1} /> : services.error ? <CareError error={services.error} /> : (
                <div role="radiogroup" aria-labelledby="care-service-h" className="space-y-2">{services.data?.map((s) => <ServiceRow key={s.serviceRef} s={s} on={s.serviceRef === serviceRef} onPick={() => { setServiceRef(s.serviceRef); setSlot(null); setKey(newRequestKey()); }} />)}</div>
              )}
            </section>
          )}
          {serviceRef && (
            <section className="kx-card space-y-3 p-5" aria-labelledby="care-time-h">
              <h2 id="care-time-h" className="text-lg">{t("care.book.pickTime")}{provider ? <span className="ms-2 text-sm font-normal text-muted-foreground">· <bdi>{loc(lang, provider.name, provider.nameAr)}</bdi></span> : null}</h2>
              {slots.isLoading ? <CardSkeleton rows={2} /> : slots.error ? <CareError error={slots.error} /> : !days.length ? <p className="text-sm text-muted-foreground" data-testid="care-no-times">{t("care.book.noTimes")}</p>
                : <SlotPicker days={days} day={shownDay} onDay={setDay} selected={slot} onSelect={(s) => { setSlot(s); setKey(newRequestKey()); hold.reset(); }} />}
              <CareError error={hold.error} testId="care-hold-error" />
              <Button size="lg" className="w-full sm:w-auto" disabled={!slot || hold.isPending} data-testid="care-hold"
                onClick={() => slot && hold.mutate({ providerId: providerId!, serviceRef, startsAt: slot.startsAt, endsAt: slot.endsAt, ...(dependantId ? { dependantId } : {}), key }, { onSuccess: (b) => { if (b.status === "HELD") setHeld(b); else if (b.status === "CONFIRMED") setDone(b); }, onError: () => { setSlot(null); void slots.refetch(); } })}>
                {hold.isPending ? t("care.book.holding") : t("care.book.hold")}
              </Button>
            </section>
          )}
        </>
      )}
    </div>
  );
}
