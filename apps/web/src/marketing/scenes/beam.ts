// A breathing light beam (8 s cycle) with specks drifting down through it and a pool of light where it lands.
import { rgba, seeded, type Vec3 } from "../geometry";
import type { SceneFactory } from "../runtime";

export const beam: SceneFactory = ({ canvas, palette, low }) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const rand = seeded(11);
  const specks = Array.from({ length: low ? 24 : 60 }, () => ({ x: rand() - 0.5, y: rand(), v: 0.015 + rand() * 0.035, s: 0.6 + rand() * 1.4 }));
  return {
    frame({ t, w, h, dpr }) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const p = palette(), c: Vec3 = p.dark ? [150, 135, 255] : p.a;
      const breathe = 0.75 + 0.25 * Math.sin((t * Math.PI) / 4), land = h * 0.86;
      for (const [spread, alpha] of [[0.3, 0.1], [0.16, 0.13], [0.05, 0.2]] as const) {
        const g = ctx.createLinearGradient(0, 0, 0, land);
        g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.55, rgba(c, alpha * breathe)); g.addColorStop(1, rgba(c, alpha * 1.4 * breathe));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(w / 2 - w * spread * 0.18, 0); ctx.lineTo(w / 2 + w * spread * 0.18, 0); ctx.lineTo(w / 2 + w * spread, land); ctx.lineTo(w / 2 - w * spread, land); ctx.closePath(); ctx.fill();
      }
      ctx.save(); ctx.translate(w / 2, land); ctx.scale(1, 0.16);
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.36);
      pool.addColorStop(0, rgba(c, 0.42 * breathe)); pool.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = pool; ctx.beginPath(); ctx.arc(0, 0, w * 0.36, 0, 6.283); ctx.fill(); ctx.restore();
      for (const s of specks) {
        const y = ((s.y + t * s.v) % 1) * land, half = w * 0.03 + (w * 0.22 * y) / land;
        ctx.fillStyle = rgba(c, 0.55 * Math.sin((Math.PI * y) / land));
        ctx.fillRect(w / 2 + s.x * 2 * half, y, s.s, s.s);
      }
    },
  };
};
