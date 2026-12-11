import { Linking } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Button, Card, Screen, T } from "@/components/ui";
import { formatDayLong, formatTime } from "@/lib/format";
import { useMyTrips } from "@/modules/medical-travel/api";

const STATUS = ["PLANNING", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CLOSED", "CANCELLED", "PLANNED", "DONE"];

function Body() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const q = useMyTrips();
  const router = useRouter();
  const off = q.error instanceof ApiError && q.error.isFeatureDisabled;
  const status = (s: string) => (STATUS.includes(s) ? t(`medicalTravel.status.${s}`) : t("medicalTravel.status.OTHER"));
  return (
    <Screen testID="medical-travel" style={{ gap: 12 }}>
      <T muted>{t("medicalTravel.hint")}</T>
      {q.isLoading ? <LoadingState /> : off ? <UnavailableState featureKey={(q.error as ApiError).featureKey} /> : !q.data ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.length === 0 ? (
        <T testID="medical-travel-empty">{t("medicalTravel.empty")}</T>
      ) : q.data.map((trip) => {
        const phone = trip.responsibleAgency.supportContact;
        return (
          <Card key={trip.id} testID={`trip-${trip.id}`} style={{ gap: 8 }}>
            <T variant="large" accessibilityRole="header">{trip.reference}</T>
            <Badge label={status(trip.status)} />
            <T>{t("medicalTravel.company", { name: lang === "ar" ? trip.responsibleAgency.nameAr : trip.responsibleAgency.nameEn })}</T>
            {trip.itinerary.map((item) => (
              <T key={item.id} variant="small">
                {`${formatDayLong(item.startsAt, lang)} ${formatTime(item.startsAt, lang)} · ${item.title} · ${status(item.status)}${item.atRisk ? ` · ${t("medicalTravel.atRisk")}` : ""}`}
              </T>
            ))}
            {phone ? <Button testID={`trip-call-${trip.id}`} variant="secondary" title={`${t("medicalTravel.call")} ${phone}`} onPress={() => void Linking.openURL(`tel:${phone}`)} /> : null}
          </Card>
        );
      })}
      <Button testID="medical-travel-driver" variant="secondary" title={t("medicalTravel.driver.title")} onPress={() => router.push("/medical-travel-driver" as never)} />
    </Screen>
  );
}
export default function MedicalTravelScreen() {
  return <RequireAuth><Body /></RequireAuth>;
}
