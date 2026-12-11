import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MT, useGet } from "@/api/medicalTravel";
import { Button } from "@/components/ui/button";
import { CardSkeleton } from "@/components/states";
import { Section, money, nameOf, useArabic } from "./shared";

interface Portal {
  headlineEn: string; headlineAr: string; aboutEn: string; aboutAr: string; accent: string;
  agency: { id: string; nameEn: string; nameAr: string; supportContact: string | null; languages: string[] };
  packages: Array<{ id: string; titleEn: string; titleAr: string; totalMinor: number; currency: string }>;
}

/** A company's own branded page. Requests are made on the normal marketplace screen after signing in. */
export default function PortalPage() {
  const { slug = "" } = useParams();
  const { t } = useTranslation();
  const ar = useArabic();
  const q = useGet<Portal>(`${MT}/portals/${encodeURIComponent(slug)}`);
  const p = q.data;
  // verified reviews come from the shared feedback engine; when it is off the section simply does not show
  const feedback = `/api/v1/feedback/providers/TRAVEL_AGENCY/${p?.agency.id}`;
  const rating = useGet<{ average: number; count: number }>(p ? `${feedback}/summary` : null);
  const reviews = useGet<{ items: Array<{ id: string; overall: number; comment: string | null; author: string; reply: { text: string } | null }> }>(p ? `${feedback}/reviews` : null);
  if (q.isLoading) return <CardSkeleton rows={4} />;
  if (!p) return <p className="mx-auto max-w-3xl p-4" data-testid="mt-portal-missing">{t("mt.portal.missing")}</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-5" data-testid="mt-portal">
      <header className="kx-card space-y-2 border-t-4 p-5" style={{ borderTopColor: /^#[0-9a-fA-F]{6}$/.test(p.accent) ? p.accent : undefined }}>
        <h1 className="text-2xl font-bold"><bdi>{nameOf(p.agency, ar)}</bdi></h1>
        <p className="font-medium"><bdi>{ar ? p.headlineAr || p.headlineEn : p.headlineEn || p.headlineAr}</bdi></p>
        <p className="whitespace-pre-line text-sm text-muted-foreground"><bdi>{ar ? p.aboutAr || p.aboutEn : p.aboutEn || p.aboutAr}</bdi></p>
        <p className="text-sm">{t("mt.agency.support")}: <bdi dir="ltr">{p.agency.supportContact}</bdi></p>
      </header>
      <Section title={t("mt.market.packages")}>
        {p.packages.length === 0 && <p className="text-sm text-muted-foreground">{t("mt.market.none")}</p>}
        <ul className="divide-y">{p.packages.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><bdi className="font-medium">{ar ? x.titleAr : x.titleEn}</bdi><span>{money(x.totalMinor, x.currency, ar)}</span></li>)}</ul>
        <Button asChild><Link to="/medical-travel">{t("mt.portal.request")}</Link></Button>
        <p className="text-xs text-muted-foreground">{t("mt.market.disclosure")}</p>
      </Section>
      {!!rating.data?.count && (
        <Section title={t("mt.reviews.title")}>
          <p className="text-sm font-medium">{t("mt.reviews.summary", { average: rating.data.average, count: rating.data.count })}</p>
          <ul className="divide-y text-sm">{(reviews.data?.items ?? []).map((r) => <li key={r.id} className="py-2"><p>{t("mt.reviews.stars", { count: r.overall })} · <bdi>{r.author}</bdi></p>{r.comment && <p><bdi>{r.comment}</bdi></p>}{r.reply && <p className="text-muted-foreground"><bdi>{r.reply.text}</bdi></p>}</li>)}</ul>
        </Section>
      )}
    </div>
  );
}
