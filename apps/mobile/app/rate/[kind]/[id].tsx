import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { FeedbackScreen } from "@/modules/feedback/FeedbackScreen";

const KINDS = ["booking", "pharmacy", "lab", "imaging"] as const;

/** Rate a completed Kiorly booking or order (signed in): the one Kiorly review form (contracts 1.64.0). */
export default function RateServiceScreen() {
  const p = useLocalSearchParams<{ kind: string; id: string }>();
  const { t } = useTranslation();
  const kind = (KINDS as readonly string[]).includes(String(p.kind)) ? (p.kind as (typeof KINDS)[number]) : "booking";
  return (
    <>
      <Stack.Screen options={{ title: t("fb.form.title") }} />
      <FeedbackScreen source={{ kind, id: String(p.id ?? "") }} />
    </>
  );
}
