import { cn } from "@/lib/utils";

/** The Kiorly logo (one brand, founder 11 Dec 2026): the waveform with the violet accent. Artwork in `public/kiorly/`. Theme follows the app's `.dark` class. */
const base = `${import.meta.env.BASE_URL}kiorly/kiorly-`;

function Art({ file, height, title, className, theme }: { file: "mark" | "lockup" | "lockup-ar"; height: number; title: string; className?: string; theme?: "light" | "dark" | "auto" }) {
  const img = (suffix: string, cls?: string) => <img src={`${base}${file}${suffix}.svg`} alt={title} height={height} style={{ height, width: "auto", maxWidth: "none" }} className={cn(cls, className)} />;
  if (theme === "dark") return img("-inverse");
  if (theme === "light") return img("");
  return <>{img("", "dark:hidden")}{img("-inverse", "hidden dark:block")}</>;
}

export function LogoMark({ className, title = "Kiorly", height = 32, theme }: { className?: string; title?: string; height?: number; theme?: "light" | "dark" | "auto" }) {
  return <Art file="mark" height={height} title={title} className={className} theme={theme} />;
}

/** Full lockup. `height` keeps its meaning from the old drawn logo (its ink was 60% of it): 64 = header, 56 = footer / compact. */
export function Logo({ className, height = 64, wordmark = true, title }: { className?: string; height?: number; wordmark?: boolean; title?: string }) {
  const ar = typeof document !== "undefined" && document.documentElement.lang.startsWith("ar");
  return (
    <span className={cn("inline-flex items-center", className)} dir="ltr">
      {wordmark ? <Art file={ar ? "lockup-ar" : "lockup"} height={Math.round(height * 0.66)} title={title ?? (ar ? "كيورلي" : "Kiorly")} /> : <LogoMark height={Math.min(height, 40)} title={title} />}
    </span>
  );
}
