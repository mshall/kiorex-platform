import { Logo, LogoMark } from "@/components/Logo";

/** Kept for the Kiorly admin edition call sites: both editions now render the one Kiorly brand (accent: business for the Kiorly admin, core for the super admin). */
export function KiorlyLogo({ className, height = 40, arabic = false }: { className?: string; height?: number; arabic?: boolean }) {
  return <span data-testid="kiorly-logo" lang={arabic ? "ar" : undefined}><Logo className={className} height={Math.round(height / 0.66)}/></span>;
}

export function KiorlyMark({ className, height = 28 }: { className?: string; height?: number }) {
  return <span data-testid="kiorly-mark"><LogoMark className={className} height={height}/></span>;
}
