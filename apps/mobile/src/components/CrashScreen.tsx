import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import i18next from "i18next";

const COPY = {
  en: { title: "Something went wrong", body: "This screen stopped working. Your information is safe.", retry: "Try again", home: "Go to home" },
  ar: { title: "حدث خطأ ما", body: "توقفت هذه الشاشة عن العمل. بياناتك محفوظة.", retry: "حاول مرة أخرى", home: "العودة للرئيسية" },
};

/** Route error boundary (expo-router `ErrorBoundary`): a screen that throws shows a way back instead of a blank page. Plain primitives only, so it still renders when a provider is the thing that failed. No error text is shown. */
export function CrashScreen({ retry }: { error: Error; retry: () => Promise<void> | void }) {
  const c = COPY[i18next.language?.startsWith("ar") ? "ar" : "en"];
  const button = (label: string, testID: string, onPress: () => void) => (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={{ minHeight: 48, minWidth: 200, borderRadius: 12, backgroundColor: "#362FA2", alignItems: "center", justifyContent: "center", paddingHorizontal: 20 }}>
      <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View testID="crash-screen" accessibilityRole="alert" style={{ flex: 1, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", gap: 14, padding: 28 }}>
      <Text accessibilityRole="header" style={{ color: "#1C1B22", fontSize: 20, fontWeight: "700", textAlign: "center" }}>{c.title}</Text>
      <Text style={{ color: "#4A4955", textAlign: "center" }}>{c.body}</Text>
      {button(c.retry, "crash-retry", () => void retry())}
      {button(c.home, "crash-home", () => { router.replace("/"); void retry(); })}
    </View>
  );
}
