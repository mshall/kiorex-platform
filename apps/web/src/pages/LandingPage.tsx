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
  as?: "div" | "li" | "section";
}) {
  const [ref, seen] = useReveal<HTMLDivElement>();
  const Comp = Tag as "div";
  return (
    <Comp ref={ref} className={cn("kx-reveal", className)} data-in={seen} style={{ ["--i" as string]: i }}>
      {children}
    </Comp>
  );
}

const eyebrow = "kx-eyebrow";
const btnLg = (v: "default" | "outline" | "pulse" = "default") => cn(buttonVariants({ size: "lg", variant: v }), "w-full sm:w-auto");

/** Kiorex signed-out landing (redesign Dec 2026). Proof points only: no testimonials, prices, doctor names or invented numbers (pilot). */
export default function LandingPage() {
  const { t, i18n } = useTranslation();
  const market = useMarket();
  const markets = useMarkets();
  const row = markets.data?.find((m) => m.code === market);
  const live = !!(row && row.live);
  const known = !!markets.data;

  return (
    <div className="relative space-y-24 md:space-y-32" data-testid="landing">
      {/* Ambient brand wash behind the hero only — full-bleed, RTL-safe. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[min(72vh,44rem)] overflow-hidden" aria-hidden="true">
        <div className="kx-lp-orb kx-lp-orb-a absolute -start-24 top-8 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
        <div className="kx-lp-orb kx-lp-orb-b absolute -end-16 top-24 h-80 w-80 rounded-full bg-ocean/25 blur-3xl" />
        <div className="kx-lp-mesh absolute inset-0 opacity-60" />
      </div>

      <section aria-labelledby="hero-title" className="grid items-center gap-12 overflow-x-clip pt-2 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
        <div className="min-w-0 space-y-7">
          {known && live && (
            <p
              className="kx-rise inline-flex items-start gap-2 rounded-full border border-success/40 bg-success-soft px-3.5 py-1.5 text-sm font-medium text-foreground"
              style={{ ["--i" as string]: 0 }}
              data-testid="hero-status"
            >
              <span className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-success motion-reduce:animate-none" aria-hidden="true" />
              {t("lp.hero.badgeLive")}
            </p>
          )}
          <div className="space-y-4">
            <p className={cn(eyebrow, "kx-rise")} style={{ ["--i" as string]: 1 }}>
              {t("lp.hero.eyebrow")}
            </p>
            <h1 id="hero-title" className="kx-rise max-w-2xl text-balance text-4xl leading-[1.08] sm:text-5xl lg:text-[3.35rem]" style={{ ["--i" as string]: 2 }}>
              {t("lp.hero.title")}
            </h1>
            <p className="kx-rise max-w-xl text-lg text-muted-foreground sm:text-xl" style={{ ["--i" as string]: 3 }}>
              {t("lp.hero.subtitle")}
            </p>
          </div>
          <div className="kx-rise flex flex-col gap-3 sm:flex-row sm:flex-wrap" style={{ ["--i" as string]: 4 }}>
            <Link to="/search" className={cn(btnLg(), "kx-lp-cta-glow")} data-testid="hero-find-care">
              <Search aria-hidden="true" />
              {t("lp.hero.findCare")}
            </Link>
            <Link to="/join" className={btnLg("outline")} data-testid="hero-join">
              {t("lp.hero.joinUs")}
              <ArrowRight className="rtl-flip" aria-hidden="true" />
            </Link>
          </div>
          <ul className="kx-rise flex flex-wrap gap-2 pt-1" style={{ ["--i" as string]: 5 }} aria-label={t("lp.claims.title")}>
            {(
              [
                ["proofVerified", BadgeCheck],
                ["proofSlots", CalendarClock],
                ["proofFees", Wallet],
              ] as const
            ).map(([k, Icon], i) => (
              <li
                key={k}
                className="kx-lp-chip inline-flex items-center gap-1.5 rounded-full border bg-card/80 px-3 py-1.5 text-xs font-semibold text-foreground shadow-card backdrop-blur-sm"
                style={{ ["--i" as string]: i }}
              >
                <Icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {t(`lp.hero.${k}`)}
              </li>
            ))}
          </ul>
          <p className="kx-rise text-sm text-muted-foreground" style={{ ["--i" as string]: 6 }}>
            {t("lp.hero.haveAccount")}{" "}
            <Link to="/signin" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" data-testid="hero-signin">
              {t("lp.hero.signIn")}
            </Link>
          </p>
        </div>
        <div className="kx-rise relative" style={{ ["--i" as string]: 3 }}>
          <PhoneMockup className="kx-float" />
        </div>
      </section>

      <section aria-labelledby="claims-title">
        <h2 id="claims-title" className="sr-only">
          {t("lp.claims.title")}
        </h2>
        <ul className="grid gap-4 md:grid-cols-3" data-testid="claims">
          {CLAIMS.map(({ icon: Icon, k }, i) => (
            <Reveal as="li" key={k} i={i} className="kx-card kx-claim kx-lp-lift flex items-start gap-4 p-5 ps-6">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-primary/15 to-ocean/20 text-primary shadow-card">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1.5">
                <h3 className="text-base font-semibold sm:text-lg">{t(`lp.claims.${k}.title`)}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{t(`lp.claims.${k}.body`)}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </section>

      <section aria-labelledby="care-title" className="space-y-8">
        <Reveal className="max-w-2xl space-y-3">
          <p className={eyebrow}>{t("lp.care.eyebrow")}</p>
          <h2 id="care-title" className="text-3xl md:text-4xl">
            {t("lp.care.title")}
          </h2>
          <p className="text-muted-foreground">{t("lp.care.lead")}</p>
        </Reveal>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CARE.map(({ icon: Icon, k, to }, i) => (
            <Reveal as="li" key={k} i={i}>
              <Link to={to} className="kx-card kx-card-interactive kx-lp-lift group flex h-full flex-col gap-3 p-6" data-testid={`care-${k}`}>
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-primary/15 to-ocean/15 text-primary transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="text-lg">{t(`lp.care.${k}.title`)}</h3>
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

      <section aria-labelledby="how-title" className="space-y-8" id="how">
        <Reveal className="max-w-2xl space-y-3">
          <p className={eyebrow}>{t("lp.how.eyebrow")}</p>
          <h2 id="how-title" className="text-3xl md:text-4xl">
            {t("lp.how.title")}
          </h2>
          <p className="text-muted-foreground">{t("lp.how.lead")}</p>
        </Reveal>
        <ol className="relative grid gap-5 md:grid-cols-3" data-testid="how-it-works">
          <div className="kx-lp-how-line pointer-events-none absolute start-[16.5%] end-[16.5%] top-10 hidden h-px bg-linear-to-r from-primary/0 via-primary/35 to-primary/0 md:block" aria-hidden="true" />
          {STEPS.map(({ icon: Icon, k }, i) => (
            <Reveal as="li" key={k} i={i} className="kx-card kx-lp-lift relative space-y-3 p-6">
              <span className="kx-label-num relative z-10 flex h-11 w-11 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground shadow-raised">
                {i + 1}
              </span>
              <h3 className="flex items-center gap-2 text-lg">
                <Icon className="h-5 w-5 text-ocean" aria-hidden="true" />
                {t(`lp.how.${k}.title`)}
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{t(`lp.how.${k}.body`)}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section aria-labelledby="promise-title" className="space-y-8">
        <Reveal className="max-w-2xl space-y-3">
          <p className={eyebrow}>{t("lp.promise.eyebrow")}</p>
          <h2 id="promise-title" className="text-3xl md:text-4xl">
            {t("lp.promise.title")}
          </h2>
        </Reveal>
        <ul className="grid gap-4 md:grid-cols-3">
          {PROMISE.map(({ icon: Icon, k }, i) => (
            <Reveal as="li" key={k} i={i} className="kx-glass kx-lp-lift space-y-3 rounded-2xl p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-lg font-semibold">{t(`lp.promise.items.${k}.title`)}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{t(`lp.promise.items.${k}.body`)}</p>
            </Reveal>
          ))}
        </ul>
      </section>

      <section aria-labelledby="trust-title" className="kx-hero relative overflow-hidden rounded-3xl border p-6 shadow-float md:p-12">
        <div className="kx-lp-orb absolute -end-10 -top-10 h-40 w-40 rounded-full bg-ocean/20 blur-2xl" aria-hidden="true" />
        <Reveal className="relative max-w-2xl space-y-3">
          <p className={eyebrow}>{t("lp.trust.eyebrow")}</p>
          <h2 id="trust-title" className="text-3xl md:text-4xl">
            {t("lp.trust.title")}
          </h2>
          <p className="text-muted-foreground">{t("lp.trust.lead")}</p>
        </Reveal>
        <ul className="relative mt-8 grid gap-5 sm:grid-cols-2">
          {(
            [
              [UserRoundCheck, "verified"],
              [MessageSquareText, "reviews"],
              [Shield, "privacy"],
              [Lock, "nomedical"],
            ] as [LucideIcon, string][]
          ).map(([Icon, k], i) => (
            <Reveal as="li" key={k} i={i} className="flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-card text-primary shadow-card">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h3 className="text-lg">{t(`lp.trust.${k}.title`)}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{t(`lp.trust.${k}.body`)}</p>
              </div>
            </Reveal>
          ))}
        </ul>
        <p className="relative mt-6">
          <Link to="/preferences" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
            {t("lp.trust.prefs")}
          </Link>
        </p>
      </section>

      <section aria-labelledby="kiorly-title" className="grid items-center gap-8 md:grid-cols-[1.2fr_0.8fr]">
        <Reveal className="space-y-3">
          <p className={eyebrow}>{t("lp.kiorly.eyebrow")}</p>
          <h2 id="kiorly-title" className="text-3xl md:text-4xl">
            {t("lp.kiorly.title")}
          </h2>
          <p className="max-w-xl text-muted-foreground">{t("lp.kiorly.body")}</p>
        </Reveal>
        <Reveal i={1} className="kx-card kx-lp-lift space-y-4 p-6">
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

      <section aria-labelledby="faq-title" className="mx-auto w-full max-w-3xl space-y-6" id="faq">
        <Reveal className="space-y-2">
          <h2 id="faq-title" className="text-3xl md:text-4xl">
            {t("lp.faq.title")}
          </h2>
          <p className="text-muted-foreground">{t("lp.faq.lead")}</p>
        </Reveal>
        <div className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card" data-testid="faq">
          {(["f1", "f2", "f3", "f4", "f5", "f6"] as const).map((f) => (
            <details key={f} className="group px-5 transition-colors open:bg-accent/30">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 text-start text-base font-semibold focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                {t(`lp.faq.items.${f}.q`)}
                <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <p className="kx-lp-faq-a pb-5 text-muted-foreground">{t(`lp.faq.items.${f}.a`)}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="kx-gradient-brand kx-lp-cta relative overflow-hidden rounded-3xl px-6 py-16 text-center text-white shadow-float" aria-labelledby="cta-title">
        <div className="kx-lp-shimmer pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative space-y-4">
          <h2 id="cta-title" className="text-balance text-3xl text-white md:text-4xl">
            {t("lp.cta.title")}
          </h2>
          <p className="mx-auto max-w-xl text-white/90">{t("lp.cta.body")}</p>
          <div className="flex flex-col items-stretch justify-center gap-3 pt-4 sm:flex-row sm:items-center">
            <Link to="/join" className={cn(buttonVariants({ size: "lg", variant: "pulse" }), "sm:w-auto")} data-testid="cta-join">
              {t("lp.hero.joinUs")}
            </Link>
            <Link
              to="/search"
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                "border-white/50 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto",
              )}
            >
              {t("lp.cta.browse")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
