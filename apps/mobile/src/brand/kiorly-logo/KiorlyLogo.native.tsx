// <KiorlyLogo /> for React Native / Expo (react-native-svg). Same model, geometry and props as the web component.
import * as React from "react";
import { useColorScheme, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, G, Line, Path, Polyline, Rect } from "react-native-svg";
import { buildLogo, colorOf, resolveProduct, wordmarkStroke, type KiorlyBrandProduct, type KiorlyLogoSize, type KiorlyLogoTheme, type KiorlyLogoVariant, type Piece } from "./model";

export interface KiorlyLogoProps { product?: KiorlyBrandProduct | string; theme?: KiorlyLogoTheme; variant?: KiorlyLogoVariant; size?: KiorlyLogoSize; decorative?: boolean; title?: string; lang?: "en" | "ar"; color?: string; style?: StyleProp<ViewStyle>; testID?: string }
const camel = (k: string) => k.replace(/-(\w)/g, (_, x: string) => x.toUpperCase());
function draw(p: Piece, i: number, color: string) {
  const { tag, ...a } = p.shape; const at: Record<string, string> = {}; for (const [k, v] of Object.entries(a)) at[camel(k)] = v;
  const paint = p.kind === "fill" ? { fill: color } : { fill: "none", stroke: color, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (p.kind === "stroke" && (p.role === "wordmark" || p.role === "accent")) at.strokeWidth = wordmarkStroke["stroke-width"];
  const C = { rect: Rect, path: Path, polyline: Polyline, line: Line, circle: Circle }[tag as "rect"] as React.ComponentType<any>;
  return <C key={i} {...at} {...paint} />;
}
export function KiorlyLogo({ product, theme = "auto", variant = "full", size = "md", decorative = false, title, lang = "en", color = "#000000", style, testID }: KiorlyLogoProps) {
  const scheme = useColorScheme(); const t = theme === "auto" ? (scheme === "dark" ? "dark" : "light") : theme;
  const m = buildLogo({ product: resolveProduct(product as string), theme: t, variant, size, lang });
  const label = decorative ? undefined : title ?? m.label;
  return (
    <Svg width={+m.width.toFixed(2)} height={m.height} viewBox={m.viewBox} color={color} style={style} testID={testID} accessible={!decorative} accessibilityRole={decorative ? undefined : "image"} accessibilityLabel={label} importantForAccessibility={decorative ? "no-hide-descendants" : "yes"}>
      {m.badge ? <Rect x="0" y="0" width="80" height="80" rx="18" fill={t === "dark" ? "#191D30" : "#FFFFFF"} /> : null}
      <G>{m.pieces.map((p, i) => draw(p, i, colorOf(m, p.role)))}</G>
    </Svg>
  );
}
export default KiorlyLogo;
