import { useRef, type KeyboardEvent } from "react";
import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

/**
 * Accessible 1-5 star scale (radio group with roving focus: arrows move and select, Home/End jump). Stars always read 1 → 5 left to right (the
 * rating scale is a number line, also in Arabic), with the word for the chosen value announced and shown.
 */
export function StarScale({ value, onChange, label, size = "lg", id, describedBy, testId }: { value: number; onChange: (n: number) => void; label: string; size?: "lg" | "md"; id?: string; describedBy?: string; testId?: string }) {
  const { t } = useTranslation();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (n: number) => { const v = Math.min(5, Math.max(1, n)); onChange(v); refs.current[v - 1]?.focus(); };
  const onKey = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === "ArrowRight" || k === "ArrowUp") { e.preventDefault(); move((value || 0) + 1); }
    else if (k === "ArrowLeft" || k === "ArrowDown") { e.preventDefault(); move((value || 2) - 1); }
    else if (k === "Home") { e.preventDefault(); move(1); }
    else if (k === "End") { e.preventDefault(); move(5); }
  };
  const big = size === "lg";
  return (
    <div className="flex flex-col items-start gap-1.5">
      <div id={id} role="radiogroup" aria-label={label} aria-describedby={describedBy} className="flex gap-1" dir="ltr" onKeyDown={onKey} data-testid={testId}>
        {[1, 2, 3, 4, 5].map((n) => {
          const on = n <= value;
          return (
            <button
              key={n} ref={(el) => { refs.current[n - 1] = el; }} type="button" role="radio" aria-checked={value === n} tabIndex={value ? (value === n ? 0 : -1) : n === 1 ? 0 : -1}
              aria-label={t("fb.form.starAria", { n, word: t(`fb.form.stars.${n}`) })} onClick={() => onChange(n)} data-testid={testId ? `${testId}-${n}` : undefined}
              className={cn("group flex items-center justify-center rounded-xl outline-none transition-transform focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-90", big ? "h-12 w-12" : "h-11 w-11")}
            >
              <Star aria-hidden="true" className={cn("transition-all duration-150 group-hover:scale-110", big ? "h-9 w-9" : "h-6 w-6", on ? "fill-pulse text-pulse drop-shadow-sm" : "fill-transparent text-muted-foreground/60")} strokeWidth={1.6} />
            </button>
          );
        })}
      </div>
      {big && <p className="min-h-5 text-sm font-medium text-foreground" aria-hidden="true">{value ? t(`fb.form.stars.${value}`) : " "}</p>}
    </div>
  );
}

/** Read-only stars with a partial last star (aria-hidden; the number next to it carries the meaning). */
export function StarsDisplay({ value, size = "sm", className }: { value: number; size?: "xs" | "sm" | "md"; className?: string }) {
  const s = size === "xs" ? "h-3 w-3" : size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span className={cn("inline-flex gap-0.5", className)} dir="ltr" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, value - (n - 1)));
        return (
          <span key={n} className={cn("relative inline-block", s)}>
            <Star className={cn("absolute inset-0 text-border", s)} strokeWidth={1.6} />
            {fill > 0 && <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}><Star className={cn("fill-pulse text-pulse", s)} strokeWidth={1.6} /></span>}
          </span>
        );
      })}
    </span>
  );
}
