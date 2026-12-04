import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { EmptyState } from "@/components/states";
import { Screen } from "@/components/ui";
import { SURVEY_TOKEN_RE } from "@/lib/deepLink";
import { FeedbackScreen } from "@/modules/feedback/FeedbackScreen";

/** A provider's review invitation (signed sv1 link, no sign-in): the one Kiorex review form (contracts 1.64.0). */
export default function ReviewInviteScreen() {
  const { token: raw } = useLocalSearchParams<{ token: string }>();
  const token = Array.isArray(raw) ? raw[0] : raw;
  const { t } = useTranslation();
  return (
    <>
      <Stack.Screen options={{ title: t("fb.form.title") }} />
      {token && SURVEY_TOKEN_RE.test(token) ? <FeedbackScreen source={{ token }} /> : <Screen><EmptyState icon="alert" title={t("fb.form.err.invalid")} /></Screen>}
    </>
  );
}
