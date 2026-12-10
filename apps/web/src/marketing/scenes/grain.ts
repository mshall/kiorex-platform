// Grain morph: connected molecules fall into a heap and rise into a generic human silhouette (an illustration, not anyone's anatomy or data).
// Progress follows the page's scroll through the host's [data-kxm-track] ancestor (normal scrolling, reversible), or set("progress", 0..1).
import { clamp01, formPoint, mix, rgba, seeded, smooth, type Vec3 } from "../geometry";
import type { SceneFactory } from "../runtime";

/** Draws the generic standing figure into a 200x420 box. */
function figure(g: CanvasRenderingContext2D) {
  const limb = (pts: [number, number][], width: number) => { g.lineWidth = width; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  g.fillStyle = g.strokeStyle = "#000"; g.lineCap = "round"; g.lineJoin = "round";
  g.beginPath(); g.ellipse(100, 42, 25, 31, 0, 0, 6.283); g.fill();
  limb([[100, 66], [100, 92]], 22);
  g.beginPath(); g.moveTo(58, 98); g.quadraticCurveTo(100, 82, 142, 98); g.quadraticCurveTo(128, 160, 122, 190); g.quadraticCurveTo(134, 216, 130, 232); g.lineTo(70, 232); g.quadraticCurveTo(66, 216, 78, 190); g.quadraticCurveTo(72, 160, 58, 98); g.fill();
  limb([[62, 105], [44, 170], [34, 232]], 20); limb([[138, 105], [156, 170], [166, 232]], 20);
  limb([[84, 230], [80, 316], [76, 398]], 28); limb([[116, 230], [120, 316], [124, 398]], 28);
}

/** `count` points spread evenly inside the generic figure, x about -0.45..0.45 and y -0.95..0.95. Deterministic; empty without a 2D canvas. */
export function figureSamples(count: number, rand: () => number): [number, number][] {
  const mask = document.createElement("canvas"); mask.width = 200; mask.height = 420;
  const g = mask.getContext("2d", { willReadFrequently: true });
  if (!g) return [];
  figure(g);
  const data = g.getImageData(0, 0, 200, 420).data, inside: [number, number][] = [];
  for (let y = 0; y < 420; y += 2) for (let x = 0; x < 200; x += 2) if (data[(y * 200 + x) * 4 + 3]! > 128) inside.push([x, y]);
  if (!inside.length) return [];
  const step = inside.length / count;
  return Array.from({ length: count }, (_, i) => { const [x, y] = inside[Math.floor((i + rand() * 0.8) * step) % inside.length]!; return [(x - 100) / 215, (y - 211) / 215]; });
}

export const grain: SceneFactory = ({ canvas, host, palette, low }) => {
  const ctx = canvas.getContext("2d");
  const mask = document.createElement("canvas"); mask.width = 200; mask.height = 420;
  const mg = mask.getContext("2d", { willReadFrequently: true });
  if (!ctx || !mg) return null;
  figure(mg);
  const data = mg.getImageData(0, 0, 200, 420).data, inside: [number, number][] = [];
  for (let y = 0; y < 420; y += 2) for (let x = 0; x < 200; x += 2) if (data[(y * 200 + x) * 4 + 3]! > 128) inside.push([x, y]);
  if (!inside.length) return null;
  const rand = seeded(31), count = low ? 2200 : 5200;
  const grains = Array.from({ length: count }, (_, i) => {
    const [fx, fy] = inside[Math.floor(rand() * inside.length)]!;
    const [cx, cy] = formPoint("infinity", i / count);
    const hx = (rand() + rand() + rand() - 1.5) * 0.62;
    return { cx: cx * 0.8 + (rand() - 0.5) * 0.12, cy: cy * 0.8 - 0.1 + (rand() - 0.5) * 0.12, hx, hy: 0.86 - rand() * Math.max(0.02, 0.3 * (1 - (hx / 0.94) ** 2)), fx: (fx + rand() * 2 - 101) / 220, fy: (fy + rand() * 2 - 210) / 220, d: rand(), tone: i % 5 };
  });
  let manual: number | null = null, shown = 0;
  const scrollProgress = () => {
    const track = host.closest<HTMLElement>("[data-kxm-track]") ?? host;
    const r = track.getBoundingClientRect(), vh = window.innerHeight || 1;
    return clamp01((vh * 0.85 - r.top) / Math.max(1, Math.min(r.height, vh) * 0.9));
  };
  return {
    set(k, v) { if (k === "progress") manual = clamp01(Number(v)); if (k === "replay") { shown = 0; manual = null; } },
    frame({ t, dt, w, h, dpr, still }) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const goal = still ? 1 : (manual ?? scrollProgress());
      shown = still ? 1 : shown + (goal - shown) * Math.min(1, dt * 3.5);
      const unit = Math.min(w / 2.2, h / 2.05);
      const p = palette(), a: Vec3 = p.dark ? [160, 150, 255] : p.a;
      const tones = [a, a, mix(a, p.b, 0.7), mix(a, [255, 255, 255], 0.4), p.c].map((c) => rgba(c, 0.82));
      for (let tone = 0; tone < 5; tone++) {
        ctx.fillStyle = tones[tone]!;
        for (let i = tone; i < grains.length; i += 5) {
          const g = grains[i]!;
          const fall = smooth((shown * 2.1 - g.d * 0.35) / 0.75), rise = smooth((shown * 2.1 - 1.05 - (1 - (g.fy + 1) / 2) * 0.45 - g.d * 0.1) / 0.5);
          const x = g.cx + (g.hx - g.cx) * fall + (g.fx - g.hx) * rise + Math.sin(t * 1.7 + g.d * 30) * 0.006 * (1 - rise * 0.6);
          const y = g.cy + (g.hy - g.cy) * fall * fall + (g.fy - g.hy) * rise;
          ctx.fillRect(w / 2 + x * unit, h / 2 + y * unit, 1.7, 1.7);
        }
      }
    },
  };
};
