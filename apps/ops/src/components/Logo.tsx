import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { KiorlyLogo } from "@/brand/kiorly-logo";
import { OPS_PRODUCT } from "@/lib/edition";
import type { KiorlyBrandProduct } from "@/brand/kiorly-logo";

/** Ops console logo. Kiorly logo (Unified Brand Identity V1.0, 11 Dec 2026). Geometry comes only from the founder SVGs via the brand kit; the product accent changes only the accent bars and "ly".
 *  `product` is presentation only (never authorisation). Theme follows the app's `.dark` class through CSS variables. */
export function LogoMark({ className, title = "Kiorly", height = 32, product = OPS_PRODUCT }: { className?: string; title?: string; height?: number; theme?: "light" | "dark" | "auto"; product?: KiorlyBrandProduct | string }) {
  return <KiorlyLogo product={product} variant="icon" size={height} title={title} className={className} />;
}

/** Full lockup. `height` keeps its earlier meaning (a box whose ink is about 60%), so existing call sites stay the same size. */
export function Logo({ className, height = 64, wordmark = true, title, product = OPS_PRODUCT }: { className?: string; height?: number; wordmark?: boolean; title?: string; product?: KiorlyBrandProduct | string }) {
  const { i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  return (
    <span className={cn("inline-flex items-center", className)} dir="ltr">
      {wordmark
        ? <KiorlyLogo product={product} variant="full" size={Math.round(height * 0.66)} lang={ar ? "ar" : "en"} title={title ?? (ar ? "كيورلي" : "Kiorly")} />
        : <LogoMark height={Math.min(height, 40)} title={title} product={product} />}
    </span>
  );
}
