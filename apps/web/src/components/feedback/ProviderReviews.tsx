import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BadgeCheck, Flag, MessageSquareReply, MessagesSquare, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardSkeleton, ErrorState } from "@/components/states";
import { StatusChip } from "@/components/kit";
import { ApiError } from "@/api/errors";
import { labelOf, REPORT_REASONS, useProviderReviews, useProviderSummary, useReportReview, type ProviderType, type PublicReview, type Sort, type Summary } from "@/api/feedback";
import { formatDay, formatNumber, formatRating } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StarsDisplay } from "./Stars";

/** Average, verified count, 5→1 distribution and the per-aspect averages of one provider. Shows "New" under the small-sample threshold. */
export function RatingSummaryCard({ s }: { s: Summary }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const max = Math.max(1, ...Object.values(s.distribution));
  return (
    <div className="kx-card grid gap-6 p-5 sm:p-6 md:grid-cols-2 md:items-start md:gap-10" data-testid="rating-summary">
      <div className="space-y-5">
      <div className="flex items-center gap-4" aria-label={t("fb.summary.ratingAria", { avg: formatRating(s.average, lang), count: s.count })} role="group">
        <p className="kx-label-num text-5xl font-semibold leading-none" data-testid="rating-average">{s.count ? formatRating(s.average, lang) : "–"}</p>
        <div className="space-y-1">
          <StarsDisplay value={s.average} size="md" />
          <p className="text-sm text-muted-foreground" data-testid="rating-count">{t("fb.summary.count", { count: s.count })}</p>
          {s.isNew && <StatusChip tone="info" dot={false} title={t("fb.summary.newHint")} data-testid="rating-new"><Sparkles className="h-3 w-3" aria-hidden="true" />{t("fb.summary.new")}</StatusChip>}
        </div>
      </div>
      <div className="space-y-1.5" role="group" aria-label={t("fb.summary.distribution")}>
        {[5, 4, 3, 2, 1].map((n) => {
          const c = s.distribution[String(n)] ?? 0;
          return (
            <div key={n} className="flex items-center gap-2.5 text-xs" dir="ltr" aria-label={t("fb.summary.starsRow", { n, count: c })} role="img">
              <span className="kx-label-num w-3 text-end font-medium">{n}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-linear-to-r from-pulse to-pulse/70 transition-[width] duration-500" style={{ width: `${(c / max) * 100}%` }} /></div>
              <span className="kx-label-num w-7 text-muted-foreground">{formatNumber(c, lang, 0)}</span>
            </div>
          );
        })}
      </div>
      </div>
      {s.dimensions.length > 0 && (
        <div className="space-y-2" data-testid="rating-aspects">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("fb.summary.byAspect")}</p>
          <ul className="space-y-2">
            {s.dimensions.map((d) => (
              <li key={d.key} className="space-y-1" data-testid={`aspect-${d.key}`}>
                <div className="flex items-center justify-between gap-3 text-sm"><span>{labelOf(d, lang)}</span><span className="kx-label-num font-semibold">{formatRating(d.average, lang)}</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full bg-linear-to-r from-primary to-ocean" style={{ width: `${(d.average / 5) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ReportDialog({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const rep = useReportReview();
  const [reason, setReason] = useState<string>("OFFENSIVE");
  const done = rep.isSuccess;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); rep.reset(); } }}>
      <DialogContent data-testid="report-dialog">
        <DialogHeader><DialogTitle>{t("fb.report.title")}</DialogTitle><DialogDescription>{t("fb.report.hint")}</DialogDescription></DialogHeader>
        {done ? <p role="status" className="text-sm font-medium" data-testid="report-sent">{t(rep.data?.status === "ALREADY_REPORTED" ? "fb.report.already" : "fb.report.sent")}</p> : (
          <fieldset className="space-y-2">
            <legend className="sr-only">{t("fb.report.title")}</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 text-sm", reason === r && "border-primary bg-accent")}>
                <input type="radio" name="report-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="h-4 w-4 accent-primary" />{t(`fb.report.reasons.${r}`)}
              </label>
            ))}
          </fieldset>
        )}
        <DialogFooter>
          {!done && <Button onClick={() => rep.mutate({ id, reason })} disabled={rep.isPending} data-testid="report-send">{t("fb.report.send")}</Button>}
          {rep.error && <p role="alert" className="text-sm text-destructive">{rep.error instanceof ApiError ? rep.error.message : t("fb.form.err.generic")}</p>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReviewItem({ r, providerName }: { r: PublicReview; providerName: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [reporting, setReporting] = useState(false);
  const initial = (r.author ?? "✓").trim()[0];
  return (
    <li className="kx-card space-y-3 p-4 sm:p-5" data-testid="public-review">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary" aria-hidden="true">{initial}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="font-semibold"><bdi>{r.author ?? t("fb.list.anonymous")}</bdi></p>
            <StatusChip tone="success" dot={false} data-testid="verified-visit"><BadgeCheck className="h-3 w-3" aria-hidden="true" />{t("fb.list.verified")}</StatusChip>
          </div>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1" role="img" aria-label={t("fb.form.starAria", { n: r.overall, word: t(`fb.form.stars.${r.overall}`) })}><StarsDisplay value={r.overall} size="xs" /></span>
            <span>{formatDay(r.createdAt, lang)}</span>{r.edited && <span>· {t("fb.list.edited")}</span>}
          </p>
        </div>
        <Button variant="ghost" size="sm" className="h-11 shrink-0 text-muted-foreground" onClick={() => setReporting(true)} aria-label={`${t("fb.report.button")}: ${r.author ?? t("fb.list.anonymous")}`} data-testid="report-open"><Flag className="h-4 w-4" aria-hidden="true" /><span className="sr-only sm:not-sr-only sm:ms-1">{t("fb.report.button")}</span></Button>
      </div>
      {r.comment && <p className="whitespace-pre-line leading-relaxed" dir="auto">{r.comment}</p>}
      {r.tags.length > 0 && <ul className="flex flex-wrap gap-1.5">{r.tags.map((tg) => <li key={tg.key}><StatusChip tone={tg.tone === "NEGATIVE" ? "warning" : "neutral"} dot={false}>{labelOf(tg, lang)}</StatusChip></li>)}</ul>}
      {r.reply && (
        <div className="rounded-xl border-s-4 border-primary/60 bg-muted/60 p-3 text-sm" data-testid="provider-reply">
          <p className="mb-1 flex items-center gap-1.5 font-semibold"><MessageSquareReply className="h-4 w-4 text-primary" aria-hidden="true" />{t("fb.form.reply", { name: providerName })}</p>
          <p className="whitespace-pre-line" dir="auto">{r.reply.text}</p>
        </div>
      )}
      <ReportDialog id={r.id} open={reporting} onClose={() => setReporting(false)} />
    </li>
  );
}

/** The reviews block of a provider profile: summary, sort and filters, verified reviews with the provider's reply, report button. */
export function ProviderReviews({ type, providerRef, providerName, headingId = "reviews-title" }: { type: ProviderType; providerRef: string; providerName: string; headingId?: string }) {
  const { t, i18n } = useTranslation();
  const [sort, setSort] = useState<Sort>("recent");
  const [stars, setStars] = useState<number | undefined>();
  const [withComment, setWithComment] = useState(false);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PublicReview[]>([]);
  const sum = useProviderSummary(type, providerRef);
  const list = useProviderReviews(type, providerRef, { sort, stars, withComment, page });
  const shown = page === 1 ? list.data?.items ?? [] : [...items, ...(list.data?.items ?? [])].filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
  const reset = (f: () => void) => { f(); setPage(1); setItems([]); };
  const chip = (on: boolean) => cn("inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/60");
  return (
    <section aria-labelledby={headingId} className="space-y-4" data-testid="provider-reviews">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id={headingId} className="kx-section-title">{t("fb.summary.title")}</h2>
        <p className="text-xs text-muted-foreground">{t("fb.profile.verifiedOnly")}</p>
      </div>
      {sum.isLoading ? <CardSkeleton rows={1} /> : sum.error ? <ErrorState error={sum.error} onRetry={() => void sum.refetch()} /> : sum.data!.count === 0 ? (
        <div className="kx-card flex flex-col items-center gap-2 px-5 py-8 text-center" data-testid="reviews-empty"><MessagesSquare className="h-9 w-9 text-muted-foreground" aria-hidden="true" /><p className="font-medium">{t("fb.summary.empty")}</p><p className="text-sm text-muted-foreground">{t("fb.summary.emptyHint")}</p></div>
      ) : (
        <>
          <RatingSummaryCard s={sum.data!} />
          <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label={t("fb.list.filter")}>
            <label className="sr-only" htmlFor="fb-sort">{t("fb.list.sort")}</label>
            <select id="fb-sort" value={sort} onChange={(e) => reset(() => setSort(e.target.value as Sort))} className="h-11 rounded-full border bg-card px-4 text-sm font-medium" data-testid="reviews-sort">
              {(["recent", "highest", "lowest"] as const).map((s) => <option key={s} value={s}>{t(`fb.list.${s}`)}</option>)}
            </select>
            <button type="button" aria-pressed={!stars && !withComment} className={chip(!stars && !withComment)} onClick={() => reset(() => { setStars(undefined); setWithComment(false); })}>{t("fb.list.all")}</button>
            <button type="button" aria-pressed={withComment} className={chip(withComment)} onClick={() => reset(() => setWithComment((v) => !v))} data-testid="filter-comments">{t("fb.list.withComment")}</button>
            {[5, 4, 3, 2, 1].map((n) => <button key={n} type="button" aria-pressed={stars === n} className={cn(chip(stars === n), "kx-label-num")} onClick={() => reset(() => setStars((s) => (s === n ? undefined : n)))} aria-label={t("fb.summary.starsRow", { n, count: sum.data!.distribution[String(n)] ?? 0 })} data-testid={`filter-stars-${n}`}>{t("fb.list.starsN", { n })}</button>)}
          </div>
          {list.isLoading && page === 1 ? <CardSkeleton rows={2} /> : list.error ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : shown.length === 0 ? (
            <p className="kx-card p-5 text-sm text-muted-foreground">{t("fb.list.noMatch")}</p>
          ) : (
            <>
              <ul className="space-y-3" aria-live="polite">{shown.map((r) => <ReviewItem key={r.id} r={r} providerName={providerName} />)}</ul>
              <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                <span className="kx-label-num">{t("fb.list.showing", { shown: formatNumber(shown.length, i18n.language, 0), total: formatNumber(list.data!.total, i18n.language, 0) })}</span>
                {shown.length < list.data!.total && <Button variant="outline" onClick={() => { setItems(shown); setPage((p) => p + 1); }} disabled={list.isFetching} data-testid="reviews-more">{t("fb.list.more")}</Button>}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
