import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CalendarClock, CalendarPlus, FileCheck2, Info, ScanLine, TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { IconTile, PageHeader, StatusBanner, StatusChip, type Tone } from "@/components/kit";
import { bookingCancellable, referralBookable, referralDisplayState, useCancelImagingBooking, useImagingBookings, useImagingReferrals, type ImagingBooking, type ImagingReferral, type ReferralState } from "@/api/imaging";
import { formatDate, formatDayLong, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE: Record<ReferralState, Tone> = { ISSUED: "success", BOOKED: "info", CANCELLED: "danger", SUPERSEDED: "warning", EXPIRED: "neutral", FULFILLED: "info" };
const bookingTone = (s: string): Tone => (s === "CANCELLED" || s === "NO_SHOW" ? "neutral" : s === "COMPLETED" ? "info" : "success");

function ReferralCard({ r }: { r: ImagingReferral }) {
  const { t, i18n } = useTranslation();
  const state = referralDisplayState(r);
  const name = t(`imaging.modality.${r.modality}`, { defaultValue: r.modality });
  return (
    <li className="kx-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center" data-testid="imaging-referral" data-state={state}>
      <IconTile tone={TONE[state]}><ScanLine /></IconTile>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold">{name}</h3>
          <StatusChip tone={TONE[state]} data-testid="imaging-referral-state">{t(`imaging.state.${state}`)}</StatusChip>
          {r.priority !== "ROUTINE" && <StatusChip tone={r.priority === "STAT" ? "danger" : "warning"}>{t(`imaging.priority.${r.priority}`, { defaultValue: r.priority })}</StatusChip>}
        </div>
        <p className="text-sm text-muted-foreground">{t("imaging.issuedOn", { date: formatDate(r.issuedAt, i18n.language) })} · {t("imaging.validUntil", { date: formatDayLong(r.validUntil, i18n.language) })}</p>
        {state === "SUPERSEDED" && <p className="text-sm text-muted-foreground">{t("imaging.supersededHint")}</p>}
        {state === "CANCELLED" && <p className="text-sm text-muted-foreground">{t("imaging.cancelledHint")}</p>}
      </div>
      {referralBookable(r) && (
        <Link to={`/imaging/book/${encodeURIComponent(r.referralId)}?modality=${encodeURIComponent(r.modality)}`} className={cn(buttonVariants(), "shrink-0")} data-testid="imaging-book">
          <CalendarPlus aria-hidden="true" />{t("imaging.bookCta")}<span className="sr-only">: {name}</span>
        </Link>
      )}
    </li>
  );
}

function BookingCard({ b, onCancel }: { b: ImagingBooking; onCancel: (b: ImagingBooking) => void }) {
  const { t, i18n } = useTranslation();
  const name = t(`imaging.modality.${b.modality}`, { defaultValue: b.modality });
  return (
    <li className="kx-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center" data-testid="imaging-booking" data-status={b.status}>
      <IconTile tone={bookingTone(b.status)}><CalendarClock /></IconTile>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2"><h3 className="text-base font-semibold">{name}</h3><StatusChip tone={bookingTone(b.status)}>{t(`imaging.bstatus.${b.status}`, { defaultValue: b.status })}</StatusChip></div>
        <p className="text-sm"><span>{formatDayLong(b.slotStartsAt, i18n.language)}</span> · <span className="kx-label-num" dir="ltr">{formatTime(b.slotStartsAt, i18n.language)}</span></p>
        {b.reportReleased && <p className="flex items-center gap-1.5 text-sm font-medium text-success" data-testid="imaging-report-ready"><FileCheck2 className="h-4 w-4" aria-hidden="true" />{t("imaging.reportReady")}</p>}
      </div>
      {bookingCancellable(b) && <Button variant="outline" className="shrink-0" onClick={() => onCancel(b)} data-testid="imaging-cancel">{t("imaging.cancelBooking")}<span className="sr-only">: {name}</span></Button>}
    </li>
  );
}

/** `/imaging`: the same journey as the app's Imaging screen. Referrals come from the issuing clinic; a scan is booked only against one (FD-R03). */
export default function ImagingPage() {
  const { t } = useTranslation();
  const [sp] = useSearchParams();
  const refs = useImagingReferrals();
  const bks = useImagingBookings();
  const cancel = useCancelImagingBooking();
  const [target, setTarget] = useState<ImagingBooking | null>(null);
  const booked = sp.get("booked") === "1";
  const items = refs.data?.items ?? [];
  const doCancel = () => target && cancel.mutate(target.id, {
    onSuccess: () => { setTarget(null); toast.success(t("imaging.bstatus.CANCELLED")); },
    onError: () => { setTarget(null); toast.error(t("imaging.cancelFailed")); },
  });
  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="imaging">
      <PageHeader title={t("imaging.title")} hint={t("imaging.hint")} icon={<ScanLine />} />
      {booked && <StatusBanner tone="success" icon={<CalendarClock />} title={t("imaging.booked")} data-testid="imaging-booked" />}
      <StatusBanner tone="info" icon={<Info />} data-testid="imaging-referral-only"><p>{t("imaging.referralOnly")}</p></StatusBanner>

      <section aria-labelledby="imaging-referrals-h" className="space-y-3">
        <h2 id="imaging-referrals-h" className="text-xl">{t("imaging.referrals")}</h2>
        {refs.isLoading ? <CardSkeleton rows={2} /> : refs.error ? <ErrorState error={refs.error} onRetry={() => void refs.refetch()} />
          : !items.length ? <EmptyState icon={<ScanLine className="h-10 w-10" aria-hidden="true" />} title={t("imaging.noReferrals")} hint={t("imaging.noReferralsHint")} />
          : <ul className="space-y-3" data-testid="imaging-referrals">{items.map((r) => <ReferralCard key={`${r.referralId}-${r.version}`} r={r} />)}</ul>}
      </section>

      <section aria-labelledby="imaging-bookings-h" className="space-y-3">
        <h2 id="imaging-bookings-h" className="text-xl">{t("imaging.bookings")}</h2>
        {bks.isLoading ? <CardSkeleton rows={1} /> : bks.error ? <ErrorState error={bks.error} onRetry={() => void bks.refetch()} />
          : !bks.data?.length ? <p className="kx-card p-4 text-sm text-muted-foreground" data-testid="imaging-no-bookings">{t("imaging.noBookings")}</p>
          : <ul className="space-y-3" data-testid="imaging-bookings">{bks.data.map((b) => <BookingCard key={b.id} b={b} onCancel={setTarget} />)}</ul>}
      </section>

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent data-testid="imaging-cancel-dialog">
          <DialogHeader><DialogTitle>{t("imaging.cancelTitle")}</DialogTitle><DialogDescription>{t("imaging.cancelBody")}</DialogDescription></DialogHeader>
          {cancel.isError && <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><TriangleAlert className="h-4 w-4" aria-hidden="true" />{t("imaging.cancelFailed")}</p>}
          <DialogFooter><Button variant="outline" onClick={() => setTarget(null)}>{t("appointment.keep")}</Button><Button variant="destructive" onClick={doCancel} disabled={cancel.isPending} data-testid="imaging-cancel-confirm">{t("imaging.cancelConfirm")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
