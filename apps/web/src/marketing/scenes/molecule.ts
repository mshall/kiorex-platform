// Connected-care molecule: shaded spheres flowing along closed formations (infinity, trefoil, halo, orb), with a pointer wake and a colour burst.
// Decorative only: it encodes no health, genetic or clinical data. Options: set("form", FormId | "next"), set("burst", true).
// A host with data-kxm-form="figure" starts as the flowing ribbon and settles into a generic human silhouette (an illustration, not anatomy).
import { FORMS, formPoint, mix, rgba, seeded, type FormId, type Vec3 } from "../geometry";
import type { SceneFactory } from "../runtime";
import { figureSamples } from "./grain";

export const molecule: SceneFactory = ({ canvas, host, palette, low }) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const toFigure = host.dataset.kxmForm === "figure";
  const rings = low ? (toFigure ? 70 : 38) : (toFigure ? 130 : 62), lanes = low ? 6 : 8;
  const rand = seeded(7);
  const balls = Array.from({ length: rings * lanes }, (_, i) => {
    const lane = i % lanes, ring = Math.floor(i / lanes);
    return { t: ring / rings + rand() * 0.006, lane, tone: rand(), size: 0.75 + rand() * 0.55, x: (rand() - 0.5) * 2, y: (rand() - 0.5) * 1.4, z: (rand() - 0.5) * 1.4, vx: 0, vy: 0, vz: 0 };
  });
  const dust = Array.from({ length: low ? 40 : 110 }, () => ({ t: rand(), r: 0.08 + rand() * 0.32, a: rand() * 6.283, s: 0.3 + rand() }));
  const body = figureSamples(rings * lanes, seeded(11));
  let form: FormId = "infinity", settle = toFigure && body.length > 0, burst = 0, px = 0, py = 0, near = false;
  let sprites: HTMLCanvasElement[] = [];
  const sprite = (base: Vec3, dark: boolean) => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(24, 21, 3, 32, 32, 31);
    grad.addColorStop(0, rgba(mix(base, [255, 255, 255], 0.82)));
    grad.addColorStop(0.45, rgba(mix(base, [255, 255, 255], dark ? 0.12 : 0.28)));
    grad.addColorStop(1, rgba(mix(base, [10, 8, 40], dark ? 0.35 : 0.12)));
    g.fillStyle = grad; g.beginPath(); g.arc(32, 32, 31, 0, 6.283); g.fill();
    return c;
  };
  const paint = () => {
    const p = palette(), lift: Vec3 = p.dark ? [150, 140, 255] : p.a;
    sprites = [lift, mix(lift, [255, 255, 255], 0.45), mix(p.b, [255, 255, 255], 0.2), p.c, mix(p.c, [255, 220, 190], 0.6)].map((c) => sprite(c, p.dark));
  };
  paint();
  return {
    theme: paint,
    pointer(x, y, inside) { px = x; py = y; near = inside; },
    set(k, v) {
      if (k === "form") settle = false;
      if (k === "form") form = v === "next" ? FORMS[(FORMS.indexOf(form) + 1) % FORMS.length]! : (FORMS.find((f) => f === v) ?? form);
      if (k === "burst") burst = v ? 1 : 0;
    },
    frame({ t, dt, w, h, dpr, still }) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      burst = Math.max(0, burst - dt * 0.45);
      if (settle && (still || t > 1.4)) { settle = false; form = "figure"; }
      const standing = form === "figure" && body.length > 0;
      const tall = h > w * 1.15;
      const unit = standing ? Math.min(w / 1.3, h / 2.05) : Math.min(w / (tall ? 2 : 2.7), h / (tall ? 2.7 : 1.9));
      const spin = Math.sin(t * 0.23) * (standing ? 0.3 : 0.42), tilt = (standing ? 0 : Math.sin(t * 0.17) * 0.18) + (near ? (py / h - 0.5) * 0.25 : 0);
      const cs = Math.cos(spin), sn = Math.sin(spin), ct = Math.cos(tilt), st = Math.sin(tilt);
      const flow = t * (0.018 + burst * 0.09);
      const drawn: { sx: number; sy: number; z: number; r: number; k: number }[] = [];
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i]!;
        const u = (b.t + flow * (1 + (b.lane % 3) * 0.12)) % 1;
        const [cx, cy, cz] = formPoint(form, u);
        const [nx, ny] = formPoint(form, (u + 0.004) % 1);
        const len = Math.hypot(nx - cx, ny - cy) || 1;
        const around = (b.lane / lanes) * 6.283 + u * 12 + t * 0.6, wide = form === "orb" ? 0.02 : 0.09;
        let tx = cx + (-(ny - cy) / len) * Math.cos(around) * wide, ty = cy + ((nx - cx) / len) * Math.cos(around) * wide;
        const tz = cz + Math.sin(around) * wide;
        let tz2 = tz;
        if (standing) {
          const [bx, by] = body[i]!;
          tx = bx + Math.sin(t * 0.9 + b.tone * 40) * 0.006; ty = by + Math.cos(t * 0.7 + b.tone * 31) * 0.006;
          tz2 = (b.size - 1.02) * 0.2 * (1 - Math.min(1, Math.abs(bx) * 1.8));
        } else if (tall) [tx, ty] = [ty, tx];
        if (still) { b.x = tx; b.y = ty; b.z = tz2; }
        else {
          // fixed 60 Hz spring steps, so the formation settles in the same time on a slow device
          for (let n = Math.min(6, Math.max(1, Math.round(dt * 60))); n > 0; n--) {
            b.vx = (b.vx + (tx - b.x) * 0.05) * 0.8; b.vy = (b.vy + (ty - b.y) * 0.05) * 0.8; b.vz = (b.vz + (tz2 - b.z) * 0.05) * 0.8;
            b.x += b.vx; b.y += b.vy; b.z += b.vz;
          }
        }
        const x = b.x * cs - b.z * sn, z0 = b.x * sn + b.z * cs, y = b.y * ct - z0 * st, z = b.y * st + z0 * ct;
        const persp = 3.2 / (3.2 - z);
        let sx = w / 2 + x * unit * persp, sy = h / 2 + y * unit * persp, glow = 0;
        if (near && !still) {
          const dx = sx - px, dy = sy - py, d = Math.hypot(dx, dy);
          if (d < 110) { const f = (1 - d / 110) ** 2; sx += (dx / (d || 1)) * f * 34; sy += (dy / (d || 1)) * f * 34; glow = f; }
        }
        const colour = burst > 0.15 || glow > 0.12 ? 3 + (b.lane % 2) : b.tone < 0.5 ? 0 : b.tone < 0.78 ? 1 : b.tone < 0.93 ? 2 : 3;
        drawn.push({ sx, sy, z, r: unit * (standing ? 0.019 : 0.031) * b.size * persp, k: colour });
      }
      drawn.sort((m, n) => m.z - n.z);
      for (const d of drawn) { ctx.globalAlpha = Math.max(0.35, Math.min(1, 0.72 + d.z * 0.5)); ctx.drawImage(sprites[d.k]!, d.sx - d.r, d.sy - d.r, d.r * 2, d.r * 2); }
      const p = palette();
      ctx.fillStyle = rgba(p.dark ? [190, 185, 255] : p.a, 0.45);
      ctx.globalAlpha = 1;
      for (const d of dust) {
        const u = (d.t + t * 0.012 * d.s) % 1;
        let [x, y] = formPoint(standing ? "halo" : form, u);
        x += Math.cos(d.a + t * d.s) * d.r; y += Math.sin(d.a + t * d.s) * d.r;
        if (tall !== standing) [x, y] = [y, x];
        ctx.fillRect(w / 2 + x * unit, h / 2 + y * unit, 1.6, 1.6);
      }
    },
  };
};
