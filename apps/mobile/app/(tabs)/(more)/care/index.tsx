import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { FamilySwitcher } from "@/components/FamilySwitcher";
import { LoadingState } from "@/components/states";
import { Banner, Button, Card, Row, Screen, T } from "@/components/ui";
import { usePatient } from "@/hooks/usePatient";
import { CARE_PRODUCTS, useCareBookings, useCareForms, useCarePlans, useCareProgrammes } from "@/modules/care/api";
import { Bookings, CareError, Forms, Plans, Programmes } from "@/modules/care/CareParts";

/** "My care" (wave 2, wc-patient): Dental, Imaging, Home nursing and Physiotherapy. Book online, coming up, forms, plans, home exercises; family access. */
function Body() {
  const { t } = useTranslation();
  const router = useRouter();
  const { selected } = usePatient();
  const dependantId = selected?.dependantId;
  const bookings = useCareBookings();
  const forms = useCareForms(dependantId);
  const plans = useCarePlans(dependantId);
  const hep = useCareProgrammes(dependantId);
  const section = (title: string, q: { isLoading: boolean; error: unknown }, body: React.ReactNode, id: string) => (
    <Card testID={id} style={{ gap: 10 }}><T variant="h2" accessibilityRole="header">{title}</T>{q.isLoading ? <LoadingState /> : q.error ? <CareError error={q.error} /> : body}</Card>
  );
  return (
    <Screen testID="care-hub" style={{ gap: 12 }}>
      <T muted>{t("care.hint")}</T>
      <Banner tone="ink" body={t("care.privacy")} testID="care-privacy" />
      <FamilySwitcher />
      <Card testID="care-book" style={{ gap: 10 }}>
        <T variant="h2" accessibilityRole="header">{t("care.book.title")}</T>
        <Row gap={8} style={{ flexWrap: "wrap" }}>
          {CARE_PRODUCTS.map((p) => <Button key={p} small variant="secondary" testID={`care-book-${p}`} title={t(`care.product.${p}`)} accessibilityLabel={`${t("care.book.cta")}: ${t(`care.product.${p}`)}`} onPress={() => router.push(`/care/book/${p}` as never)} />)}
        </Row>
      </Card>
      {section(t("care.bookings.title"), bookings, <Bookings items={bookings.data ?? []} />, "care-bookings")}
      {section(t("care.forms.title"), forms, <Forms items={forms.data ?? []} onOpen={(pid, ref) => router.push(`/care/forms/${encodeURIComponent(pid)}/${encodeURIComponent(ref)}` as never)} />, "care-forms")}
      {section(t("care.plans.title"), plans, <Plans items={plans.data ?? []} dependantId={dependantId} />, "care-plans")}
      {section(t("care.hep.title"), hep, <Programmes items={hep.data ?? []} dependantId={dependantId} />, "care-hep")}
      <Button testID="care-family-link" variant="secondary" icon="user" title={t("care.family.open")} onPress={() => router.push("/care/family" as never)} />
    </Screen>
  );
}
export default function CareScreen() { return <RequireAuth><Body /></RequireAuth>; }
