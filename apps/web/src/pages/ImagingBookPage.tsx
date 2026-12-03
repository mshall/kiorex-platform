import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, Check, Info, MapPin, ScanLine, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/api/errors";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { PageHeader, Row, Stepper, StatusBanner } from "@/components/kit";
import { SlotPicker } from "@/components/SlotPicker";
import { refusalKey, useBookImaging, useImagingFacilities, useImagingServices, useImagingSlots } from "@/api/imaging";
import type { Slot } from "@/api/types";
import { dayKey, formatDayLong, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One choice card in a radio group (centre or scan): 44 px+ target, selected state on the card itself. */
function Choice({ checked, onSelect, title, sub, testId, icon }: { checked: boolean; onSelect: () => void; title: string; sub?: string; testId: string; icon: React.ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={checked} onClick={onSelect} data-testid={testId}
      className={cn("kx-card flex min-h-14 w-full items-center gap-3 p-4 text-start transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring", checked ? "border-primary bg-accent" : "hover:border-primary/40")}>
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl [&_svg]:h-5 [&_svg]:w-5", checked ? "bg-primary text-primary-foreground" : "bg-muted text-ocean")} aria-hidden="true">{checked ? <Check /> : icon}</span>
      <span className="min-w-0 flex-1"><span className="block font-semibold"><bdi>{title}</bdi></span>{sub && <span className="block text-sm text-muted-foreground"><bdi>{sub}</bdi></span>}</span>
    </button>
  );
}

/**
 * `/imaging/book/:referralId`: centre, scan, time, confirm, as in the app. The referral decides the modality; only verified centres are listed;
 * nothing to pay in the app (FD-R05). Reuses the doctor booking's Stepper and SlotPicker.
 */
export default function ImagingBookPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const ar = lang.startsWith("ar");
  const nav = useNavigate();
  const { referralId = "" } = useParams();
  const [sp] = useSearchParams();
  const modality = sp.get("modality") ?? undefined;
  const [facilityId, setFacilityId] = useState<string>();
  const [serviceId, setServiceId] = useState<string>();
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fac = useImagingFacilities(modality);
  const svc = useImagingServices(facilityId, modality);
  const slots = useImagingSlots(facilityId, serviceId);
  const book = useBookImaging();
  const Back = ar ? ArrowRight : ArrowLeft;
  const modalityName = modality ? t(`imaging.modality.${modality}`, { defaultValue: modality }) : t("imaging.title");

  const days = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of (slots.data?.slots ?? []).slice(0, 120)) { const k = dayKey(s.startsAt); m.set(k, [...(m.get(k) ?? []), { slotId: s.startsAt, startsAt: s.startsAt, endsAt: s.endsAt, visitTypeId: "" }]); }
    return [...m.entries()];
  }, [slots.data]);
  const facility = fac.data?.items.find((f) => f.facilityId === facilityId);
  const service = svc.data?.items.find((s) => s.serviceId === serviceId);
  const step = slot ? 3 : serviceId ? 2 : facilityId ? 1 : 0;
  const centreName = (f: { name: string; nameAr?: string | null }) => (ar ? f.nameAr ?? f.name : f.name);
  const serviceName = (s: { nameEn: string; nameAr: string | null }) => (ar ? s.nameAr ?? s.nameEn : s.nameEn);

  const submit = () => {
    if (!facilityId || !serviceId || !slot) return;
    setMsg(null);
    book.mutate({ facilityId, serviceId, slotStartsAt: slot.startsAt, referralId }, {
      onSuccess: () => nav("/imaging?booked=1", { replace: true }),
      onError: (e) => {
        const code = e instanceof ApiError ? e.code : undefined;
        setMsg(t(refusalKey(code)));
        if (code === "SLOT_UNAVAILABLE") { setSlot(null); void slots.refetch(); }
      },
    });
  };

  if (fac.error instanceof ApiError && fac.error.isFeatureDisabled) return <ErrorState error={fac.error} />;

  return (
    <div className="mx-auto max-w-5xl space-y-5" data-testid="imaging-book-page">
      <Link to="/imaging" className="inline-flex min-h-11 items-center gap-1 text-sm text-ocean"><Back className="h-4 w-4" aria-hidden="true" />{t("imaging.backToImaging")}</Link>
      <PageHeader title={t("imaging.bookCta")} hint={t("imaging.forReferral", { modality: modalityName })} icon={<ScanLine />} />
      <Stepper steps={[t("imaging.steps.centre"), t("imaging.steps.scan"), t("imaging.steps.time"), t("imaging.steps.confirm")]} current={step} label={t("imaging.bookCta")} />
      {msg && <StatusBanner tone="warning" icon={<TriangleAlert />} data-testid="imaging-book-error"><p>{msg}</p></StatusBanner>}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="pick-centre-h" className="space-y-3">
            <h2 id="pick-centre-h" className="text-lg">{t("imaging.pickCentre")}</h2>
            {fac.isLoading ? <CardSkeleton rows={2} /> : fac.error ? <ErrorState error={fac.error} onRetry={() => void fac.refetch()} />
              : !fac.data?.items.length ? <EmptyState icon={<MapPin className="h-10 w-10" aria-hidden="true" />} title={t("imaging.noCentres")} />
              : (
                <div role="radiogroup" aria-labelledby="pick-centre-h" className="grid gap-3 sm:grid-cols-2">
                  {fac.data.items.map((f) => <Choice key={f.facilityId} testId="imaging-centre" checked={facilityId === f.facilityId} icon={<Building2 />} title={centreName(f)} sub={[f.area, f.governorate].filter(Boolean).join(" · ") || undefined}
                    onSelect={() => { setFacilityId(f.facilityId); setServiceId(undefined); setSlot(null); setDay(null); setMsg(null); }} />)}
                </div>
              )}
          </section>

          {facilityId && (
            <section aria-labelledby="pick-scan-h" className="space-y-3">
              <h2 id="pick-scan-h" className="text-lg">{t("imaging.pickService")}</h2>
              {svc.isLoading ? <CardSkeleton rows={1} /> : svc.error ? <ErrorState error={svc.error} onRetry={() => void svc.refetch()} />
                : !svc.data?.items.length ? <p className="kx-card p-4 text-sm text-muted-foreground">{t("imaging.noServices")}</p>
                : (
                  <div role="radiogroup" aria-labelledby="pick-scan-h" className="grid gap-3 sm:grid-cols-2">
                    {svc.data.items.map((s) => <Choice key={s.serviceId} testId="imaging-service" checked={serviceId === s.serviceId} icon={<ScanLine />} title={serviceName(s)} sub={t(`imaging.modality.${s.modality}`, { defaultValue: s.modality })}
                      onSelect={() => { setServiceId(s.serviceId); setSlot(null); setDay(null); setMsg(null); }} />)}
                  </div>
                )}
            </section>
          )}

          {serviceId && (
            <section aria-labelledby="pick-time-h" className="kx-card space-y-3 p-4 sm:p-5">
              <h2 id="pick-time-h" className="text-lg">{t("imaging.pickSlot")}</h2>
              {slots.isLoading ? <CardSkeleton rows={1} /> : slots.error ? <ErrorState error={slots.error} onRetry={() => void slots.refetch()} />
                : !days.length ? <p className="text-sm text-muted-foreground">{t("imaging.noSlots")}</p>
                : <SlotPicker days={days} day={day ?? days[0][0]} onDay={setDay} selected={slot} onSelect={(s) => { setSlot(s); setMsg(null); }} />}
            </section>
          )}
        </div>

        <aside className="kx-card space-y-4 p-5 lg:sticky lg:top-20" aria-labelledby="imaging-summary-h" data-testid="imaging-summary">
          <h2 id="imaging-summary-h" className="text-lg">{t("imaging.summaryTitle")}</h2>
          <dl>
            <Row label={t("imaging.steps.scan")}><span className="font-sans"><bdi>{service ? serviceName(service) : modalityName}</bdi></span></Row>
            <Row label={t("imaging.steps.centre")}><span className="font-sans">{facility ? <span className="inline-flex items-center gap-1"><bdi>{centreName(facility)}</bdi>{facility.verified && <BadgeCheck className="h-4 w-4 text-ocean" aria-label={t("imaging.verified")} />}</span> : "—"}</span></Row>
            <Row label={t("imaging.steps.time")}>{slot ? <span className="font-sans">{formatDayLong(slot.startsAt, lang)} · <span className="kx-label-num" dir="ltr">{formatTime(slot.startsAt, lang)}</span></span> : "—"}</Row>
          </dl>
          <p className="flex items-start gap-2 text-sm text-muted-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0 text-ocean" aria-hidden="true" />{t("imaging.noPaymentNote")}</p>
          <Button size="lg" className="w-full" disabled={!slot || book.isPending} onClick={submit} data-testid="imaging-confirm"><Check aria-hidden="true" />{t("imaging.confirmBooking")}</Button>
        </aside>
      </div>
    </div>
  );
}
