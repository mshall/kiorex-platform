// A navigation aid, not a medical illustration: a plain outline with the same choices as the list beside it.
import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import en from "./content.en.json";
import ar from "./content.ar.json";

type Box = [number, number, number, number]; // x, y, width, height in the 200 x 420 outline
const SHARED: Record<string, Box[]> = {
  neck: [[90, 68, 20, 16]], shoulders: [[50, 84, 34, 22], [116, 84, 34, 22]], pelvis: [[72, 202, 56, 28]],
  arms: [[36, 108, 24, 92], [140, 108, 24, 92]], hands: [[28, 202, 24, 30], [148, 202, 24, 30]], legs: [[72, 232, 24, 62], [104, 232, 24, 62], [74, 324, 22, 60], [104, 324, 22, 60]],
  knees: [[73, 296, 23, 26], [104, 296, 23, 26]], feet: [[66, 386, 30, 22], [104, 386, 30, 22]],
};
const SIDES: Record<"front" | "back", Record<string, Box[]>> = {
  front: { ...SHARED, head: [[76, 8, 48, 22]], eyes: [[84, 32, 12, 8], [104, 32, 12, 8]], ears: [[68, 32, 8, 16], [124, 32, 8, 16]], nose: [[95, 40, 10, 12]], mouth: [[88, 55, 24, 9]], chest: [[68, 108, 64, 46]], abdomen: [[70, 156, 60, 44]] },
  back: { ...SHARED, head: [[76, 8, 48, 56]], back: [[68, 108, 64, 92]] },
};

export function Anatomy() {
  const { i18n } = useTranslation();
  const x = i18n.language.startsWith("ar") ? ar : en;
  const a = x.extras.anatomy;
  const [id, setId] = useState<string | null>(null);
  const [side, setSide] = useState<"front" | "back">("front");
  const region = a.regions.find((r) => r.id === id);
  const pick = (next: string) => { setId(next); if (!SIDES[side][next]) setSide(side === "front" ? "back" : "front"); };
  const pill = (on: boolean) => cn("inline-flex min-h-11 items-center rounded-xl border px-3 text-sm font-semibold transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent");
  return (
    <section aria-label={a.areas} className="grid gap-8 md:grid-cols-[auto_1fr]" data-testid="anatomy">
      <figure className="mx-auto w-full max-w-[15rem] space-y-3">
        <div className="flex justify-center gap-2">
          {(["front", "back"] as const).map((s) => <button key={s} type="button" aria-pressed={side === s} className={pill(side === s)} onClick={() => setSide(s)}>{a[s]}</button>)}
        </div>
        {/* pointer shortcut only: the list is the accessible control */}
        <svg viewBox="0 0 200 420" aria-hidden="true" className="w-full" data-side={side}>
          {Object.entries(SIDES[side]).flatMap(([k, boxes]) =>
            boxes.map(([bx, by, w, h], i) => (
              <rect key={`${k}${i}`} x={bx} y={by} width={w} height={h} rx={Math.min(w, h) / 2.6} data-region={k} onClick={() => pick(k)}
                className={cn("cursor-pointer transition-colors", k === id ? "fill-primary" : "fill-primary/20 hover:fill-primary/45")} />
            )))}
        </svg>
        <figcaption className="text-center text-xs text-muted-foreground">{a.figure}</figcaption>
      </figure>
      <div className="min-w-0 space-y-4">
        <ul className="flex flex-wrap gap-2">
          {a.regions.map((r) => <li key={r.id}><button type="button" aria-pressed={r.id === id} className={pill(r.id === id)} onClick={() => pick(r.id)} data-testid={`area-${r.id}`}>{r.name}</button></li>)}
        </ul>
        <div className="kx-lp-glass space-y-3 p-6" aria-live="polite" data-testid="area-detail">
          {region ? (
            <>
              <h2 className="text-xl font-semibold">{region.name}</h2>
              <p><span className="font-semibold">{a.specialties}: </span>{region.specialties}</p>
              <p className="font-semibold">{a.services}</p>
              <ul className="flex flex-wrap gap-2">
                {region.services.map((s) => <li key={s}><Link to={`/${s}`} className={pill(false)}>{(x.pages as Record<string, { title: string }>)[s]!.title}</Link></li>)}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Link to="/search" className={buttonVariants({ size: "lg" })}>{a.find}</Link>
                <button type="button" className={buttonVariants({ size: "lg", variant: "outline" })} onClick={() => { setId(null); setSide("front"); }}>{a.reset}</button>
              </div>
            </>
          ) : <p className="text-muted-foreground">{a.pick}</p>}
        </div>
      </div>
    </section>
  );
}
