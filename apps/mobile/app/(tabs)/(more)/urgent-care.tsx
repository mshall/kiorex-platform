import { Linking } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { EmergencyBanner } from "@/components/EmergencyBanner";
import { Button, Card, Screen, T } from "@/components/ui";

/** Programme part 41: emergency guidance and finding care. Nothing here is dispatch or triage; the number comes from the same banner the search uses. */
export default function UrgentCare() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen testID="urgent-care" style={{ gap: 12 }}>
      <EmergencyBanner />
      <Card style={{ gap: 8 }}>
        <T>{t("urgent.notDispatch")}</T>
        <Button testID="urgent-find" variant="secondary" icon="search" title={t("urgent.find")} onPress={() => router.push("/results" as never)} />
        <Button testID="urgent-tele" variant="ghost" icon="video" title={t("urgent.tele")} onPress={() => router.push("/telemedicine" as never)} />
        <Button testID="urgent-maps" variant="ghost" icon="pin" title={t("urgent.maps")} onPress={() => void Linking.openURL(`https://www.google.com/maps/search/${encodeURIComponent(t("urgent.mapsQuery"))}`)} />
      </Card>
    </Screen>
  );
}
