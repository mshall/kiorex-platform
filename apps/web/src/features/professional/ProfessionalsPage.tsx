import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { UsersRound } from "lucide-react";
import { useDirectory, usePublicProfile } from "@/api/professional";
import { PageHeader } from "@/components/kit";
import { Input } from "@/components/ui/input";
import { formatDate, formatMinor, formatRating } from "@/lib/format";
import { Gate, Loaded, Nothing, PROFILES_FLAG, Section, useNamed } from "./shared";

function Directory() {
  const { t } = useTranslation();
  const named = useNamed();
  const [text, setText] = useState("");
  const q = useDirectory(text.trim());
  return (
    <>
      <Input aria-label={t("pro.public.search")} placeholder={t("pro.public.search")} value={text} onChange={(e) => setText(e.target.value)} />
      <Loaded q={q}>
        {(d) => d.results.length === 0 ? <Nothing /> : (
          <ul className="space-y-2">{d.results.map((p) => <li key={p.id} className="kx-card p-4"><Link className="font-semibold text-primary underline" to={`/professionals/${p.id}`}>{named(p.nameEn, p.nameAr)}</Link><p className="text-sm text-muted-foreground">{p.specialty}</p></li>)}</ul>
        )}
      </Loaded>
    </>
  );
}

function Profile({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const named = useNamed();
  const q = usePublicProfile(id);
  return (
    <Loaded q={q}>
      {(p) => (
        <div className="space-y-4">
          <Section title={named(p.nameEn, p.nameAr)} testId="pro-public">
            <p className="text-sm text-muted-foreground">{[p.specialty, p.languages.join("، ")].filter(Boolean).join(" · ")}</p>
            {(p.bioAr || p.bioEn) && <p className="text-sm">{named(p.bioEn, p.bioAr)}</p>}
          </Section>
          {p.offers.length > 0 && (
            <Section title={t("pro.public.offers")} testId="pro-offers">
              <ul className="divide-y divide-border text-sm">{p.offers.map((o) => <li key={o.providerId} className="flex flex-wrap justify-between gap-2 py-2"><Link className="font-medium text-primary underline" to={`/doctors/${o.providerId}`}>{named(o.nameEn, o.nameAr)}</Link><span>{o.feeMinor != null ? formatMinor(o.feeMinor, i18n.language, o.currency) : ""}</span></li>)}</ul>
            </Section>
          )}
          {p.locations.length > 0 && (
            <Section title={t("pro.public.locations")}>
              <ul className="space-y-2 text-sm">{p.locations.map((l) => <li key={l.facilityId}><span className="font-medium">{named(l.nameEn, l.nameAr)}</span>{l.procedures.length > 0 && <span className="block text-muted-foreground">{l.procedures.map((x) => named(x.nameEn, x.nameAr)).join("، ")}</span>}</li>)}</ul>
            </Section>
          )}
          <Section title={t("pro.public.reviews")} testId="pro-reviews">
            {p.reviews.count === 0 || p.reviews.average == null ? <Nothing /> : (
              <>
                <p className="text-sm font-semibold">{t("pro.public.rating", { average: formatRating(p.reviews.average, i18n.language), count: p.reviews.count })}</p>
                <ul className="text-sm text-muted-foreground">{p.reviews.sources.map((s) => <li key={s.providerId}>{named(s.nameEn, s.nameAr)}: {s.average != null && formatRating(s.average, i18n.language)} ({s.count})</li>)}</ul>
                <ul className="divide-y divide-border text-sm">{p.reviews.recent.map((r, i) => <li key={i} className="py-2"><p>{r.text}</p><p className="text-muted-foreground">{[r.author ?? t("pro.public.verifiedPatient"), formatRating(r.rating, i18n.language), formatDate(r.createdAt, i18n.language)].join(" · ")}</p>{r.reply && <p className="ms-3 border-s-2 border-border ps-2">{r.reply}</p>}</li>)}</ul>
              </>
            )}
          </Section>
          <p className="text-xs text-muted-foreground">{t("pro.public.disclaimer")}</p>
        </div>
      )}
    </Loaded>
  );
}

export default function ProfessionalsPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  return (
    <Gate flag={PROFILES_FLAG}>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.public.title")} icon={<UsersRound />} />
        {id ? <Profile id={id} /> : <Directory />}
      </div>
    </Gate>
  );
}
