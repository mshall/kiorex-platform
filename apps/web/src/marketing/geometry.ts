// Pure math for the marketing scenes (no DOM, no imports): closed curves, layouts, seeded noise, colour parsing. Tested by test/marketing.node.test.mjs.
export type Vec3 = [number, number, number];
export type FormId = "infinity" | "trefoil" | "halo" | "orb" | "figure";
export const FORMS: readonly FormId[] = ["infinity", "trefoil", "halo", "orb", "figure"];
const TAU = Math.PI * 2;

/** Point at t (0..1) of a closed formation, roughly inside the unit box. "figure" is a filled silhouette, placed by the scene itself; as a curve it is the halo. */
export function formPoint(form: FormId, t: number): Vec3 {
  const a = t * TAU;
  switch (form) {
    case "infinity": { const d = 1 + Math.sin(a) ** 2; return [(1.25 * Math.cos(a)) / d, (1.25 * Math.sin(a) * Math.cos(a)) / d, 0.28 * Math.sin(a)]; }
    case "trefoil": return [(Math.sin(a) + 2 * Math.sin(2 * a)) / 3.1, (Math.cos(a) - 2 * Math.cos(2 * a)) / 3.1, -Math.sin(3 * a) / 3.1];
    case "figure":
    case "halo": { const r = 0.86 + 0.09 * Math.sin(7 * a); return [r * Math.cos(a), r * 0.62 * Math.sin(a), 0.22 * Math.cos(5 * a)]; }
    case "orb": { const y = 1 - 2 * t, r = Math.sqrt(Math.max(0, 1 - y * y)), g = t * TAU * 23; return [0.82 * r * Math.cos(g), 0.82 * y, 0.82 * r * Math.sin(g)]; }
  }
}

/** Deterministic PRNG (mulberry32) so demos and screenshots are repeatable. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

/** Places `count` nodes on an ellipse, starting at the top, clockwise. `phase` in turns. Any count works (new service categories need no code). */
export function orbitLayout(count: number, rx: number, ry: number, phase = 0): { x: number; y: number; depth: number }[] {
  return Array.from({ length: count }, (_, i) => { const a = TAU * (i / count + phase) - Math.PI / 2; return { x: rx * Math.cos(a), y: ry * Math.sin(a), depth: (Math.sin(a) + 1) / 2 }; });
}

export function parseColor(v: string, fallback: Vec3): Vec3 {
  const s = v.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s)?.[1];
  if (hex) { const h = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Vec3; }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(s);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : fallback;
}

export const mix = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const rgba = (c: Vec3, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x: number): number => { const k = clamp01(x); return k * k * (3 - 2 * k); };
