import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { isUpdateRequired } from "@kiorly/mobile-foundation";
import { useTheme } from "@/theme";
import { T } from "@/components/ui";
import { loadBootstrap } from "@/lib/bootstrap";
import { EMERGENCY_NUMBER } from "@/lib/emergency";

/** Blocks a build older than the server's `minAppVersion` (GET /api/v1/bootstrap). Fails open: no answer or no minimum never locks anyone out. */
export function UpdateGate() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let live = true;
    void loadBootstrap().then((b) => { if (live) setBlocked(isUpdateRequired(Constants.expoConfig?.version, b?.minAppVersion)); });
    return () => { live = false; };
  }, []);
  if (!blocked) return null;
  return (
    <View testID="update-required" accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: colors.ground, justifyContent: "center", padding: 24, gap: 12 }]}>
      <T variant="h2" accessibilityRole="header">{t("update.title")}</T>
      <T muted>{t("update.body")}</T>
      <T>{t("update.emergency", { number: EMERGENCY_NUMBER })}</T>
    </View>
  );
}
