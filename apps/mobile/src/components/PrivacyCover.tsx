import { useEffect, useState } from "react";
import { AppState, Platform, StyleSheet, View } from "react-native";
import { useTheme } from "@/theme";

/** Hides the screen while the app is not in the foreground, so the iOS app switcher never snapshots health or business data.
 *  Not covered: RN modals draw above this view. Android takes its recents snapshot natively: see plugins/withPrivateRecents.js. */
export function PrivacyCover() {
  const { colors } = useTheme();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", (s) => setHidden(s === "inactive" || s === "background"));
    return () => sub?.remove();
  }, []);
  return hidden ? <View testID="privacy-cover" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.ground }]} /> : null;
}
