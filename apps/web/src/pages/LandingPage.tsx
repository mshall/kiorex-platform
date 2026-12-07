import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  ChevronDown,
  ExternalLink,
  FlaskConical,
  Languages,
  Lock,
  MessageSquareText,
  MonitorSmartphone,
  Pill,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRoundCheck,
  Video,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PhoneMockup } from "@/components/landing/PhoneMockup";
import { Logo } from "@/components/Logo";
import { useMarkets } from "@/api/services";
import { useMarket } from "@/components/MarketSelector";
import { useReveal } from "@/hooks/useReveal";
import { cn } from "@/lib/utils";
import { kiorlyJoinUrl } from "@/lib/hosts";

const CLAIMS: { icon: LucideIcon; k: "verified" | "slots" | "fees" }[] = [
  { icon: BadgeCheck, k: "verified" },
  { icon: CalendarClock, k: "slots" },
  { icon: Wallet, k: "fees" },
];
const CARE: { icon: LucideIcon; k: "doctors" | "labs" | "pharmacies" | "tele"; to: string }[] = [
  { icon: Stethoscope, k: "doctors", to: "/search" },
  { icon: FlaskConical, k: "labs", to: "/services" },
  { icon: Pill, k: "pharmacies", to: "/services" },
  { icon: Video, k: "tele", to: "/services" },
];
const STEPS: { icon: LucideIcon; k: "find" | "pick" | "confirm" }[] = [
  { icon: Search, k: "find" },
  { icon: CalendarClock, k: "pick" },
  { icon: ShieldCheck, k: "confirm" },
];
const PROMISE: { icon: LucideIcon; k: "p1" | "p2" | "p3" }[] = [
  { icon: Sparkles, k: "p1" },
  { icon: MonitorSmartphone, k: "p2" },
  { icon: Languages, k: "p3" },
];

function Reveal({
  children,
  i = 0,
  className,
  as: Tag = "div",
}: {
  children: React.ReactNode;
  i?: number;
  className?: string;
  as?: "div" | "li" | "ul" | "section" | "article";
}) {
  const [ref, seen] = useReveal<HTMLDivElement>();
  const Comp = Tag as "div";
  return (
    <Comp ref={ref} className={cn("kx-reveal", className)} data-in={seen} style={{ ["--i" as string]: i }}>
      {children}
    </Comp>
  );
}

const btnLg = (v: "default" | "outline" | "pulse" = "default") => cn(buttonVariants({ size: "lg", variant: v }), "w-full sm:w-auto");

/** Kiorex signed-out landing — patient-first redesign (Dec 2026). Proof points only: no testimonials, prices, doctor names or invented numbers (pilot). */
export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const market = useMarket();
  const markets = useMarkets();
  const row = markets.data?.find((m) => m.code === market);
  const live = !!(row && row.live);
  const known = !!markets.data;

  return (
    <div className="kx-lp relative" data-testid="landing">
      {/* Full-bleed hero atmosphere — one composition */}
      <section aria-labelledby="hero-title" className="kx-lp-hero relative isolate overflow-hidden">
        <div className="kx-lp-hero-bg pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
          <div className="kx-lp-hero-grid absolute inset-0" />
          <div className="kx-lp-orb kx-lp-orb-a absolute -start-[12%] top-[8%] h-[28rem] w-[28rem] rounded-full bg-ocean/25 blur-3xl" />
          <div className="kx-lp-orb kx-lp-orb-b absolute -end-[8%] top-[18%] h-[32rem] w-[32rem] rounded-full bg-primary/20 blur-3xl" />
          <div className="kx-lp-hero-fade absolute inset-x-0 bottom-0 h-32" />
        </div>

        <div className="grid items-center gap-10 pb-16 pt-4 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:pb-20 lg:pt-6">
          <div className="min-w-0 space-y-8">
            <div className="kx-rise space-y-5" style={{ ["--i" as string]: 0 }}>
              <Logo className="kx-lp-brand-mark" height={72} animated />
              {known && (
                <p
                  className={cn(
                    "inline-flex max-w-xl items-start gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium text-foreground",
                    live ? "border-success/35 bg-success-soft/90" : "border-border bg-card/80",
                  )}
                  data-testid="hero-status"
                >
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      live ? "animate-pulse bg-success motion-reduce:animate-none" : "bg-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
                  {live ? t("lp.hero.badgeLive") : t("lp.hero.badgeSoon")}
                </p>
              )}
              <h1 id="hero-title" className="kx-lp-display max-w-[20ch] text-balance text-4xl leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.5rem]">
                {t("lp.hero.title")}
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">{t("lp.hero.subtitle")}</p>
            </div>

            <div className="kx-rise flex flex-col gap-3 sm:flex-row sm:flex-wrap" style={{ ["--i" as string]: 1 }}>
              <Link to="/search" className={cn(btnLg(), "kx-lp-cta-glow")} data-testid="hero-find-care">
                <Search aria-hidden="true" />
                {t("lp.hero.findCare")}
              </Link>
              <Link to="/join" className={btnLg("outline")} data-testid="hero-join">
                {t("lp.hero.joinUs")}
                <ArrowRight className="rtl-flip" aria-hidden="true" />
              </Link>
            </div>

            <ul className="kx-rise kx-lp-proof flex flex-wrap gap-2" style={{ ["--i" as string]: 2 }} aria-label={t("lp.claims.kicker")}>
              {(
                [
                  [BadgeCheck, "proofVerified"],
                  [CalendarClock, "proofSlots"],
                  [Wallet, "proofFees"],
                ] as const
              ).map(([Icon, k]) => (
                <li key={k} className="kx-lp-proof-chip inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/90 px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm sm:text-sm">
                  <Icon className="h-3.5 w-3.5 text-ocean" aria-hidden="true" />
                  {t(`lp.hero.${k}`)}
                </li>
              ))}
            </ul>

            <p className="kx-rise text-sm text-muted-foreground" style={{ ["--i" as string]: 3 }}>
              {t("lp.hero.haveAccount")}{" "}
              <Link to="/signin" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" data-testid="hero-signin">
                {t("lp.hero.signIn")}
              </Link>
            </p>
          </div>

          <div className="kx-rise relative mx-auto w-full max-w-md lg:max-w-none" style={{ ["--i" as string]: 1 }}>
            <PhoneMockup className="kx-float kx-lp-phone" />
          </div>
        </div>
      </section>

      {/* In-page navigation — scanability without crowding the hero */}
      <nav aria-label={t("lp.nav.page")} className="kx-lp-toc sticky top-16 z-30 -mx-4 mb-14 border-y bg-background/90 px-4 py-2 backdrop-blur-md md:-mx-0 md:rounded-2xl md:border md:px-3">
        <ul className="flex gap-1 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              ["#promises", "promises"],
              ["#care", "care"],
              ["#how", "how"],
              ["#trust", "trust"],
              ["#faq", "faq"],
            ] as const
          ).map(([href, k]) => (
            <li key={k} className="shrink-0">
              <a href={href} className="kx-lp-toc-link inline-flex min-h-10 items-center rounded-xl px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                {t(`lp.nav.${k}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="space-y-24 md:space-y-28">
        {/* Promise strip — readable, dense, not a sparse card grid */}
        <section id="promises" aria-labelledby="claims-title" className="scroll-mt-28">
          <Reveal className="mb-8 max-w-2xl space-y-3">
            <p className="kx-lp-kicker">{t("lp.claims.kicker")}</p>
            <h2 id="claims-title" className="kx-lp-section-title">
              {t("lp.claims.title")}
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">{t("lp.claims.lead")}</p>
          </Reveal>
          <ul className="kx-lp-promise-rail" data-testid="claims">
            {CLAIMS.map(({ icon: Icon, k }, i) => (
              <Reveal as="li" key={k} i={i} className="kx-lp-promise-item">
                <span className="kx-lp-icon-well" aria-hidden="true">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 space-y-2">
                  <h3 className="text-lg font-semibold tracking-tight">{t(`lp.claims.${k}.title`)}</h3>
                  <p className="text-[0.95rem] leading-relaxed text-muted-foreground">{t(`lp.claims.${k}.body`)}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* Patient story — content-rich editorial band */}
        <section aria-labelledby="story-title" className="kx-lp-story scroll-mt-28">
          <div className="kx-lp-story-inner grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
            <Reveal className="space-y-4">
              <p className="kx-lp-kicker">{t("lp.story.kicker")}</p>
              <h2 id="story-title" className="kx-lp-section-title">
                {t("lp.story.title")}
              </h2>
              <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">{t("lp.story.lead")}</p>
              <p className="text-base leading-relaxed text-foreground/90">{t("lp.story.body")}</p>
            </Reveal>
            <Reveal i={1} as="ul" className="kx-lp-story-list space-y-0">
              {(["s1", "s2", "s3", "s4"] as const).map((k, i) => (
                <li key={k} className="kx-lp-story-row" style={{ ["--i" as string]: i }}>
                  <span className="kx-lp-story-num kx-label-num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold sm:text-lg">{t(`lp.story.items.${k}.title`)}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">{t(`lp.story.items.${k}.body`)}</p>
                  </div>
                </li>
              ))}
            </Reveal>
          </div>
        </section>

        {/* Care mosaic */}
        <section id="care" aria-labelledby="care-title" className="scroll-mt-28 space-y-8">
          <Reveal className="max-w-2xl space-y-3">
            <p className="kx-lp-kicker">{t("lp.care.eyebrow")}</p>
            <h2 id="care-title" className="kx-lp-section-title">
              {t("lp.care.title")}
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">{t("lp.care.lead")}</p>
          </Reveal>
          <ul className="kx-lp-care-grid">
            {CARE.map(({ icon: Icon, k, to }, i) => (
              <Reveal as="li" key={k} i={i}>
                <Link to={to} className="kx-lp-care-tile group" data-testid={`care-${k}`}>
                  <span className="kx-lp-icon-well kx-lp-icon-well-lg transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight">{t(`lp.care.${k}.title`)}</h3>
                  <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{t(`lp.care.${k}.body`)}</p>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                    {t("lp.care.open")}
                    <ArrowRight className="rtl-flip h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
                  </span>
                </Link>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* How it works */}
        <section aria-labelledby="how-title" className="scroll-mt-28 space-y-8" id="how">
          <Reveal className="max-w-2xl space-y-3">
            <p className="kx-lp-kicker">{t("lp.how.eyebrow")}</p>
            <h2 id="how-title" className="kx-lp-section-title">
              {t("lp.how.title")}
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">{t("lp.how.lead")}</p>
          </Reveal>
          <ol className="kx-lp-steps relative" data-testid="how-it-works">
            <div className="kx-lp-how-line pointer-events-none absolute start-[16.5%] end-[16.5%] top-11 hidden h-px md:block" aria-hidden="true" />
            {STEPS.map(({ icon: Icon, k }, i) => (
              <Reveal as="li" key={k} i={i} className="kx-lp-step">
                <span className="kx-lp-step-num relative z-10 kx-label-num">{i + 1}</span>
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  <Icon className="h-5 w-5 text-ocean" aria-hidden="true" />
                  {t(`lp.how.${k}.title`)}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">{t(`lp.how.${k}.body`)}</p>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* Designed for patients */}
        <section aria-labelledby="promise-title" className="scroll-mt-28 space-y-8">
          <Reveal className="max-w-2xl space-y-3">
            <p className="kx-lp-kicker">{t("lp.promise.eyebrow")}</p>
            <h2 id="promise-title" className="kx-lp-section-title">
              {t("lp.promise.title")}
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">{t("lp.promise.lead")}</p>
          </Reveal>
          <ul className="grid gap-5 md:grid-cols-3">
            {PROMISE.map(({ icon: Icon, k }, i) => (
              <Reveal as="li" key={k} i={i} className="kx-lp-glass space-y-3 p-6">
                <span className="kx-lp-icon-well">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="text-lg font-semibold">{t(`lp.promise.items.${k}.title`)}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{t(`lp.promise.items.${k}.body`)}</p>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* Trust */}
        <section id="trust" aria-labelledby="trust-title" className="kx-lp-trust scroll-mt-28 relative overflow-hidden">
          <div className="kx-lp-orb absolute -end-10 -top-10 h-44 w-44 rounded-full bg-ocean/20 blur-2xl" aria-hidden="true" />
          <Reveal className="relative max-w-2xl space-y-3">
            <p className="kx-lp-kicker">{t("lp.trust.eyebrow")}</p>
            <h2 id="trust-title" className="kx-lp-section-title">
              {t("lp.trust.title")}
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">{t("lp.trust.lead")}</p>
          </Reveal>
          <ul className="relative mt-10 grid gap-6 sm:grid-cols-2">
            {(
              [
                [UserRoundCheck, "verified"],
                [MessageSquareText, "reviews"],
                [Shield, "privacy"],
                [Lock, "nomedical"],
              ] as [LucideIcon, string][]
            ).map(([Icon, k], i) => (
              <Reveal as="li" key={k} i={i} className="flex items-start gap-4">
                <span className="kx-lp-icon-well shrink-0">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-semibold">{t(`lp.trust.${k}.title`)}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{t(`lp.trust.${k}.body`)}</p>
                </div>
              </Reveal>
            ))}
          </ul>
          <p className="relative mt-8">
            <Link to="/preferences" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
              {t("lp.trust.prefs")}
            </Link>
          </p>
        </section>

        {/* Kiorex / Kiorly */}
        <section aria-labelledby="kiorly-title" className="grid items-center gap-8 md:grid-cols-[1.15fr_0.85fr]">
          <Reveal className="space-y-3">
            <p className="kx-lp-kicker">{t("lp.kiorly.eyebrow")}</p>
            <h2 id="kiorly-title" className="kx-lp-section-title">
              {t("lp.kiorly.title")}
            </h2>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">{t("lp.kiorly.body")}</p>
          </Reveal>
          <Reveal i={1} className="kx-lp-split-card space-y-5 p-6">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
              Kiorex <span className="font-normal text-muted-foreground">{t("lp.kiorly.patient")}</span>
            </p>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-ocean" aria-hidden="true" />
              Kiorly <span className="font-normal text-muted-foreground">{t("lp.kiorly.provider")}</span>
            </p>
            <a
              href={kiorlyJoinUrl(i18n.language)}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full")}
              data-testid="landing-providers"
            >
              {t("lp.kiorly.cta")}
              <ExternalLink aria-hidden="true" />
              <span className="sr-only"> ({t("lp.kiorly.external")})</span>
            </a>
          </Reveal>
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq-title" className="mx-auto w-full max-w-3xl scroll-mt-28 space-y-6" id="faq">
          <Reveal className="space-y-2">
            <h2 id="faq-title" className="kx-lp-section-title">
              {t("lp.faq.title")}
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground">{t("lp.faq.lead")}</p>
          </Reveal>
          <div className="kx-lp-faq divide-y overflow-hidden" data-testid="faq">
            {(["f1", "f2", "f3", "f4", "f5", "f6"] as const).map((f) => (
              <details key={f} className="group px-5 transition-colors open:bg-accent/25">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 text-start text-base font-semibold focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  {t(`lp.faq.items.${f}.q`)}
                  <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <p className="kx-lp-faq-a pb-5 leading-relaxed text-muted-foreground">{t(`lp.faq.items.${f}.a`)}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing CTA */}
        <section className="kx-gradient-brand kx-lp-cta relative overflow-hidden rounded-[1.75rem] px-6 py-16 text-center text-white shadow-float md:py-20" aria-labelledby="cta-title">
          <div className="kx-lp-shimmer pointer-events-none absolute inset-0 opacity-35" aria-hidden="true" />
          <div className="relative space-y-5">
            <h2 id="cta-title" className="text-balance text-3xl font-semibold tracking-tight text-white md:text-4xl">
              {t("lp.cta.title")}
            </h2>
            <p className="mx-auto max-w-xl text-base leading-relaxed text-white/90 sm:text-lg">{t("lp.cta.body")}</p>
            <div className="flex flex-col items-stretch justify-center gap-3 pt-2 sm:flex-row sm:items-center">
              <Link to="/join" className={cn(buttonVariants({ size: "lg", variant: "pulse" }), "sm:w-auto")} data-testid="cta-join">
                {t("lp.hero.joinUs")}
              </Link>
              <Link
                to="/search"
                className={cn(
                  buttonVariants({ size: "lg", variant: "outline" }),
                  "border-white/55 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto",
                )}
              >
                {t("lp.cta.browse")}
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
