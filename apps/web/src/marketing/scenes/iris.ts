// Visual-intelligence concept: a seeded point cloud grows into an iris and the camera moves toward its centre. Procedural illustration only:
// it is not a medical image, and it shows no measurement, detection or confidence value. set("replay", true), set("zoom", 0..1).
import { clamp01, mix, rgba, seeded, smooth, type Vec3 } from "../geometry";
import type { SceneFactory } from "../runtime";

export const iris: SceneFactory = ({ canvas, palette, low }) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const rand = seeded(23), count = low ? 3200 : 7800;
  const points = Array.from({ length: count }, (_, i) => {
    const ring = rand() ** 0.7, petals = 17;
    const a = rand() * 6.283;
    const fib = Math.sin(a * petals + ring * 9) * 0.05 + Math.sin(a * 47) * 0.02;
    return { a, r: 0.2 + ring * (0.78 + fib), z: (rand() - 0.5) * 0.2 + Math.sin(ring * 6.283) * 0.16, tone: i % 7, born: ring * 0.8 + rand() * 0.2 };
  });
  let age = 0, zoom = 0, zoomTo = 0, px = 0, py = 0;
  return {
    set(k, v) { if (k === "replay") { age = 0; zoomTo = 0; zoom = 0; } if (k === "zoom") zoomTo = clamp01(Number(v)); },
    pointer(x, y, inside) { px = inside ? x : 0; py = inside ? y : 0; },
    frame({ t, dt, w, h, dpr, still }) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      age = still ? 9 : age + dt;
      zoom += (zoomTo - zoom) * (still ? 1 : Math.min(1, dt * 2.2));
      const p = palette(), a: Vec3 = p.dark ? [150, 140, 255] : p.a;
      const tones = [a, a, mix(a, p.b, 0.6), p.b, mix(a, [255, 255, 255], p.dark ? 0.5 : 0.25), mix(p.b, a, 0.3), p.c].map((c) => rgba(c, 0.85));
      const cam = 1 + smooth(zoom) * 2.4, unit = (Math.min(w, h) / 2.2) * cam;
      const lookX = px ? (px / w - 0.5) * 0.14 : Math.sin(t * 0.3) * 0.03, lookY = py ? (py / h - 0.5) * 0.14 : 0;
      for (let tone = 0; tone < 7; tone++) {
        ctx.fillStyle = tones[tone]!;
        for (const q of points) {
          if (q.tone !== tone) continue;
          const grow = smooth((age * 0.55 - q.born) * 2.5);
          if (grow <= 0) continue;
          const ang = q.a + t * 0.015 + (1 - grow) * 1.4, depth = 1 / (1 - q.z * 0.35 * cam * 0.5);
          const open = 1 + smooth(zoom) * 0.16 * Math.sin(q.a * 3);
          const x = w / 2 + (Math.cos(ang) * q.r * grow * open + lookX * (1.1 - q.r)) * unit * depth;
          const y = h / 2 + (Math.sin(ang) * q.r * grow * open + lookY * (1.1 - q.r)) * unit * depth;
          if (x < 0 || y < 0 || x > w || y > h) continue;
          const s = (low ? 1.7 : 1.5) * depth * (1 + zoom * 0.7);
          ctx.fillRect(x, y, s, s);
        }
      }
      const R = 0.2 * unit;
      const core = ctx.createRadialGradient(w / 2 + lookX * unit, h / 2 + lookY * unit, 0, w / 2 + lookX * unit, h / 2 + lookY * unit, R);
      core.addColorStop(0, rgba([12, 8, 36], 0.92)); core.addColorStop(0.75, rgba([30, 22, 80], 0.75)); core.addColorStop(1, rgba(a, 0));
      ctx.fillStyle = core; ctx.beginPath(); ctx.arc(w / 2 + lookX * unit, h / 2 + lookY * unit, R, 0, 6.283); ctx.fill();
    },
  };
};
