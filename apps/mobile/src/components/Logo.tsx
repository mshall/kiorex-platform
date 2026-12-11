import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme";
import { KiorexLogo } from "@/brand/kiorly/native/KiorexLogo";

/** Kiorly artwork from the brand kit (_brand, vendored in src/brand/kiorly; never redrawn): violet + purple waveform with the coral pulse; white + light purple on dark grounds. */
export function KiorexMark({ width = 60, light = false }: { width?: number; light?: boolean }) {
  const { scheme } = useTheme();
  return <View aria-hidden><KiorexLogo variant="mark" product="staff" tone={light || scheme === "dark" ? "inverse" : "color"} height={width * 0.68} /></View>;
}

/** Kiorly lockup (Arabic UI: كيورلي, mark on the right). `height` keeps the call sites' older scale (artwork is half of it). */
export function Lockup({ height = 64, light = false }: { height?: number; light?: boolean }) {
  const { scheme } = useTheme();
  const { i18n } = useTranslation();
  return <KiorexLogo variant="lockup" product="staff" lang={i18n.language} tone={light || scheme === "dark" ? "inverse" : "color"} height={height / 2} />;
}
