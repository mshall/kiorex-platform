import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmergencyBanner } from "@/components/EmergencyBanner";
import { isEmergencyQuery } from "@/lib/emergency";
import { mapKeywordToSpecialty, track } from "@/lib/analytics";
import { AREAS, areaAr } from "@/lib/areas";
import { toQuery } from "@/lib/searchParams";

/** Care search in the hero: the same /search?q=&area= contract as the results page. An emergency phrase gets guidance only and no analytics event. */
export function HeroSearch() {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [emergency, setEmergency] = useState(false);
  const ar = i18n.language.startsWith("ar");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const urgent = isEmergencyQuery(q);
    setEmergency(urgent);
    if (!urgent) track("search_started", { specialtyCode: mapKeywordToSpecialty(q) });
    const query = toQuery({ q: q.trim() || undefined, area: urgent ? undefined : area || undefined, sort: "earliest", page: 1 }).toString();
    nav(query ? `/search?${query}` : "/search");
  };
  const field = "relative flex min-h-12 items-center rounded-xl";
  const ring = "rounded-xl outline-hidden focus-visible:ring-[3px] focus-visible:ring-ring"; // on the control itself, at full strength
  return (
    <div className="space-y-3">
      <form onSubmit={submit} role="search" aria-label={t("search.label")} className="grid gap-1.5 rounded-2xl border bg-card p-1.5 shadow-float sm:grid-cols-[1fr_auto_auto]" data-testid="hero-search">
        <div className={field}>
          <Search className="pointer-events-none absolute start-3 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("search.label")} placeholder={t("lp.hero.searchPlaceholder")} className={`h-12 w-full min-w-0 bg-transparent pe-3 ps-11 text-base ${ring}`} data-testid="hero-search-input" />
        </div>
        <div className={`${field} border-t sm:border-s sm:border-t-0`}>
          <MapPin className="pointer-events-none absolute start-3 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <select value={area} onChange={(e) => setArea(e.target.value)} aria-label={t("filters.area")} className={`h-12 w-full min-w-0 bg-transparent pe-3 ps-11 text-base font-medium sm:w-44 ${ring}`} data-testid="hero-search-area">
            <option value="">{t("lp.hero.anyArea")}</option>
            {AREAS.map((a) => <option key={a} value={a}>{ar ? areaAr[a] : a}</option>)}
          </select>
        </div>
        <Button type="submit" size="lg" className="rounded-xl" data-testid="hero-find-care">{t("lp.hero.findCare")}</Button>
      </form>
      {emergency && <EmergencyBanner />}
    </div>
  );
}
