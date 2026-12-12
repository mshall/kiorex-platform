import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states";
import type { SearchParams } from "@/api/types";
import type { Vertical } from "@/lib/searchIntent";

const ROUTE: Record<Vertical, string> = { lab: "/lab", imaging: "/imaging", pharmacy: "/pharmacy" };

/** A request that is about a lab, an imaging centre or a pharmacy: those have their own pages, so the doctor search is not run and no "0 doctors" is printed. */
export function ServiceRedirect({ service }: { service: Vertical }) {
  const { t } = useTranslation();
  return (
    <EmptyState title={t(`sr.service.${service}.title`)} hint={t(`sr.service.${service}.body`)} action={<Button asChild><Link to={ROUTE[service]} data-testid="service-redirect-cta">{t(`sr.service.${service}.cta`)}</Link></Button>} />
  );
}

type Kind = "unsupported_area" | "unavailable_specialty" | "no_match" | "full_schedule";
/** Separate empty states, each with the one action that fits it. The query is always preserved. */
export function SearchEmpty({ kind, params, apply }: { kind: Kind; params: SearchParams; apply: (p: SearchParams) => void }) {
  const { t } = useTranslation();
  const keepQuery = { q: params.q, sort: params.sort } as SearchParams;
  if (kind === "unsupported_area") {
    return <EmptyState title={t("sr.empty.unsupportedArea.title")} hint={t("sr.empty.unsupportedArea.body")} action={<div className="flex flex-wrap justify-center gap-2"><Button variant="outline" onClick={() => apply({ ...params, district: undefined, page: 1 })} data-testid="empty-pick-area">{t("sr.empty.unsupportedArea.pick")}</Button><Button variant="outline" onClick={() => apply({ ...params, serviceLocation: undefined, district: undefined, careType: undefined, page: 1 })} data-testid="empty-clinics">{t("sr.empty.unsupportedArea.alt")}</Button></div>} />;
  }
  if (kind === "unavailable_specialty") {
    return <EmptyState title={t("sr.empty.unavailableSpecialty.title")} hint={t("sr.empty.unavailableSpecialty.body")} action={<Button variant="outline" onClick={() => apply({ ...params, specialty: undefined, page: 1 })} data-testid="empty-all-specialties">{t("sr.empty.unavailableSpecialty.cta")}</Button>} />;
  }
  if (kind === "full_schedule") {
    return <EmptyState title={t("sr.empty.fullSchedule.title")} hint={t("sr.empty.fullSchedule.body")} action={<Button variant="outline" onClick={() => apply({ ...params, availableWithinDays: undefined, page: 1 })} data-testid="empty-widen">{t("sr.empty.fullSchedule.cta")}</Button>} />;
  }
  return <EmptyState title={t("sr.empty.noMatch.title")} hint={t("sr.empty.noMatch.body")} action={<Button variant="outline" onClick={() => apply(keepQuery)} data-testid="empty-clear-filters">{t("sr.empty.noMatch.cta")}</Button>} />;
}
