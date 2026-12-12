import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CalendarCheck, ClipboardList, FlaskConical, Pill } from "lucide-react";
import { useSearchDoctors } from "@/api/hooks";
import { homeExperimentKey, homeVariantOf, type HomeVariant } from "@/lib/home-experiments";
import { loadAssignments, recordExposure } from "@/lib/experiments";

/** Variant for the signed-out home hero. A until the server says otherwise; never blocks render. Exposure is recorded once, and only when the variant actually rendered. */
export function useHomeVariant(): { variant: HomeVariant; exposed: (rendered: HomeVariant) => void } {
  const { i18n } = useTranslation();
  const [state, setState] = useState<{ v: HomeVariant; key: string | null }>({ v: "A", key: null });
  useEffect(() => {
    let live = true;
    void loadAssignments("landing.home.hero_layout", i18n.language.startsWith("ar") ? "ar" : "en").then((list) => { if (live) setState({ v: homeVariantOf(list), key: homeExperimentKey(list) }); });
    return () => { live = false; };
  }, [i18n.language]);
  return { variant: state.v, exposed: (rendered) => { if (state.key && rendered === state.v && state.v !== "A") void recordExposure(state.key); } };
}

/** Variant B: the continuity after the visit, labelled as an example (never live data). */
export function HeroJourney() {
  const { t } = useTranslation();
  const steps = [{ k: "book", Icon: CalendarCheck }, { k: "rx", Icon: Pill }, { k: "result", Icon: FlaskConical }, { k: "follow", Icon: ClipboardList }] as const;
  return (
    <div className="kx-lp-glass space-y-4 p-5" data-testid="hero-journey" data-variant="B">
      <p className="kxm-demo-tag" data-testid="hero-journey-label">{t("lp.hero.journey.example")}</p>
      <ol className="space-y-3">
        {steps.map(({ k, Icon }, i) => (
          <li key={k} className="flex items-start gap-3">
            <span className="kx-lp-icon-well" aria-hidden="true"><Icon className="h-5 w-5" /></span>
            <span className="min-w-0"><span className="block text-xs font-semibold text-muted-foreground"><span className="kx-label-num">{i + 1}</span></span><span className="block font-semibold">{t(`lp.hero.journey.${k}.title`)}</span><span className="block text-sm text-muted-foreground">{t(`lp.hero.journey.${k}.body`)}</span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Variant C: the next real bookable slots. Renders nothing (the caller falls back to A) unless there is at least one. */
export function useNearbySlots(enabled: boolean) {
  const q = useSearchDoctors({ sort: "earliest", availableWithinDays: 1, page: 1 }, enabled);
  const items = (q.data?.items ?? []).filter((d) => d.bookable && !d.sponsored && d.nextSlots.length > 0).slice(0, 3);
  return { items, ready: !q.isLoading };
}
export function HeroNearby({ items }: { items: ReturnType<typeof useNearbySlots>["items"] }) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  const time = (iso: string) => new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" }).format(new Date(iso));
  return (
    <div className="kx-lp-glass space-y-3 p-5" data-testid="hero-nearby" data-variant="C">
      <h2 className="text-base font-semibold">{t("lp.hero.nearby.title")}</h2>
      <ul className="space-y-2">
        {items.map((d) => (
          <li key={d.id}>
            <Link to={`/doctors/${d.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2 text-sm hover:border-primary/50">
              <span className="min-w-0"><span className="block truncate font-semibold">{ar ? d.nameAr : d.nameEn}</span><span className="block truncate text-muted-foreground">{ar ? d.areaAr : d.areaEn}</span></span>
              <span className="shrink-0 font-semibold text-primary">{time(d.nextSlots[0]!.startsAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
