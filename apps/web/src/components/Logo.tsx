import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { KiorlyLogo } from "@/brand/kiorly-logo";

/** Kiorly logo (Unified Brand Identity V1.0): the shared founder component, core product accent. Never mirrored in RTL; the theme follows the app's tokens
 *  (theme="auto"), so light and dark need no second file. Below 28px the component draws the icon on its own. */
export function LogoMark({ className, title = "Kiorly", height = 32, theme }: { className?: string; title?: string; height?: number; theme?: "light" | "dark" | "auto" }) {
  return <KiorlyLogo product="core" variant="icon" size={height} theme={theme ?? "auto"} title={title || undefined} decorative={!title} className={className} />;
}

/** Full lockup. `height` keeps its earlier meaning (a box whose ink is about 60%), so existing call sites stay the same size. */
export function Logo({ className, height = 64, wordmark = true, title }: { className?: string; height?: number; wordmark?: boolean; title?: string }) {
  const { i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  return (
    <span className={cn("inline-flex items-center", className)} dir="ltr">
      {wordmark
        ? <KiorlyLogo product="core" size={Math.round(height * 0.66)} lang={ar ? "ar" : "en"} title={title ?? (ar ? "كيورلي" : "Kiorly")} />
        : <LogoMark height={Math.min(height, 40)} title={title ?? "Kiorly"} />}
    </span>
  );
}
