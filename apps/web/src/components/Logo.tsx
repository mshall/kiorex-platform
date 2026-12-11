import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

/** Kiorly patient logo (founder, 11 Dec 2026): the waveform with the violet patient accent. Artwork in `public/brand/`, copied from the brand kit.
 *  Light and dark are separate files, switched by the app's `.dark` class. */
const base = `${import.meta.env.BASE_URL}brand/kiorly-`;

function Art({ file, height, title, className, theme }: { file: string; height: number; title: string; className?: string; theme?: "light" | "dark" | "auto" }) {
  const img = (suffix: string, cls?: string) => <img src={`${base}${file}${suffix}.svg`} alt={title} height={height} style={{ height, width: "auto", maxWidth: "none" }} className={cn(cls, className)} />;
  if (theme === "light") return img("");
  if (theme === "dark") return img("-inverse");
  return <>{img("", "dark:hidden")}{img("-inverse", "hidden dark:block")}</>;
}

export function LogoMark({ className, title = "Kiorly", height = 32, theme }: { className?: string; title?: string; height?: number; theme?: "light" | "dark" | "auto" }) {
  return <Art file="mark" height={height} title={title} className={className} theme={theme} />;
}

/** Full lockup. `height` keeps its earlier meaning (a box whose ink is about 60%), so existing call sites stay the same size. */
export function Logo({ className, height = 64, wordmark = true, title }: { className?: string; height?: number; wordmark?: boolean; title?: string }) {
  const { i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  return (
    <span className={cn("inline-flex items-center", className)} dir="ltr">
      {wordmark ? <Art file={ar ? "lockup-ar" : "lockup"} height={Math.round(height * 0.66)} title={title ?? (ar ? "كيورلي" : "Kiorly")} /> : <LogoMark height={Math.min(height, 40)} title={title} />}
    </span>
  );
}
