import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { HeartHandshake, ShieldCheck, Stethoscope, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardSkeleton } from "@/components/states";
import { FamilySwitcher } from "@/components/FamilySwitcher";
import { PageHeader, StatusBanner } from "@/components/kit";
import { BookingsList, CareError, FormsList, ICONS, PlansList, ProductTiles, ProgrammesList, Section } from "@/components/care/CareBits";
import { useCareBookings, useCareForms, useCarePlans, useCareProgrammes } from "@/api/care";
import { usePatient } from "@/hooks/usePatient";

/** `/care`: "My care" for the Kiorly vertical products (Dental, Imaging, Home nursing, Physiotherapy). Book online, coming up, forms, plans, home exercises, family access. */
export default function CareHubPage() {
  const { t } = useTranslation();
  const { dependantId } = usePatient();
  const bookings = useCareBookings();
  const forms = useCareForms(dependantId);
  const plans = useCarePlans(dependantId);
  const hep = useCareProgrammes(dependantId);
  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="care-hub">
      <PageHeader title={t("care.title")} hint={t("care.hint")} icon={<Stethoscope />} actions={<Button asChild variant="outline" size="sm"><Link to="/care/family" data-testid="care-family-link"><Users aria-hidden="true" />{t("care.family.open")}</Link></Button>} />
      <StatusBanner tone="neutral" icon={<ShieldCheck />} data-testid="care-privacy"><p>{t("care.privacy")}</p></StatusBanner>
      <FamilySwitcher />
      <Section id="care-book" title={t("care.book.title")} icon={<HeartHandshake />}><ProductTiles /></Section>
      <Section id="care-bookings" title={t("care.bookings.title")} icon={ICONS.calendar}>
        {bookings.isLoading ? <CardSkeleton rows={1} /> : bookings.error ? <CareError error={bookings.error} /> : <BookingsList items={bookings.data ?? []} />}
      </Section>
      <Section id="care-forms" title={t("care.forms.title")} icon={ICONS.forms}>
        {forms.isLoading ? <CardSkeleton rows={1} /> : forms.error ? <CareError error={forms.error} /> : <FormsList items={forms.data ?? []} />}
      </Section>
      <Section id="care-plans" title={t("care.plans.title")} icon={ICONS.plans}>
        {plans.isLoading ? <CardSkeleton rows={1} /> : plans.error ? <CareError error={plans.error} /> : <PlansList items={plans.data ?? []} dependantId={dependantId} />}
      </Section>
      <Section id="care-hep" title={t("care.hep.title")} icon={ICONS.hep}>
        {hep.isLoading ? <CardSkeleton rows={1} /> : hep.error ? <CareError error={hep.error} /> : <ProgrammesList items={hep.data ?? []} dependantId={dependantId} />}
      </Section>
    </div>
  );
}
