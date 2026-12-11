import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme";
import { KiorlyLogo } from "@/brand/kiorly-logo/KiorlyLogo.native";

/** Kiorly icon mark (founder artwork via the vendored KiorlyLogo, never redrawn). `light` forces the dark-ground tone (for an indigo ground). */
export function KiorlyMark({ width = 60, light = false }: { width?: number; light?: boolean }) {
  const { scheme } = useTheme();
  return <View aria-hidden><KiorlyLogo product="core" variant="icon" size={width} theme={light || scheme === "dark" ? "dark" : "light"} decorative /></View>;
}

/** Kiorly lockup (core, patient app). `height` keeps the call sites' older scale (artwork is half of it). Arabic UI gets the Arabic name. */
export function Lockup({ height = 64, light = false }: { height?: number; light?: boolean }) {
  const { scheme } = useTheme();
  const { i18n } = useTranslation();
  return <KiorlyLogo product="core" variant="full" size={height / 2} lang={i18n.language.startsWith("ar") ? "ar" : "en"} theme={light || scheme === "dark" ? "dark" : "light"} title="Kiorly" />;
}
