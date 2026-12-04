import { Sparkles, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatNumber, formatRating } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Default small-sample threshold (the server's newBelowCount; ops can change it). */
export const NEW_BELOW = 3;

/**
 * Listing-card rating: star, average and verified count; under the small-sample threshold the card says "New" instead of an average that a single
 * review would decide. Search sorts by the Bayesian-weighted score on the server.
 */
export function RatingBadge({ average, count, newBelow = NEW_BELOW, className }: { average: number | null | undefined; count: number; newBelow?: number; className?: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  if (!count || count < newBelow || average == null) {
    return (
      <span className={cn("inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-xs font-semibold text-info", className)} title={t("fb.summary.newHint")} data-testid="rating-badge-new">
        <Sparkles className="h-3 w-3" aria-hidden="true" />{t("fb.summary.new")}
        {count > 0 && <span className="sr-only">{t("fb.summary.count", { count })}</span>}
      </span>
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm", className)} aria-label={t("fb.summary.ratingAria", { avg: formatRating(average, lang), count })} role="img" data-testid="rating-badge">
      <Star className="h-4 w-4 fill-pulse text-pulse" aria-hidden="true" />
      <b className="kx-label-num">{formatRating(average, lang)}</b>
      <span className="kx-label-num text-muted-foreground">({formatNumber(count, lang, 0)})</span>
    </span>
  );
}
