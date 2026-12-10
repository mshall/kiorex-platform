// Connected-care ecosystem: a liquid core with orbiting nodes. The nodes are the page's own buttons ([data-kxm-node] inside the host): the scene only
// positions them, so keyboard, touch and screen readers work without WebGL or canvas. Any number of nodes. set("select", id).
import { mix, orbitLayout, rgba, type Vec3 } from "../geometry";
import type { SceneFactory } from "../runtime";

export const orbit: SceneFactory = ({ canvas, host, palette }) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const nodes = [...host.querySelectorAll<HTMLElement>("[data-kxm-node]")];
  let selected = "", phase = 0, px = 0, py = 0, near = false, hold = false;
  const stop = () => { hold = true; }, go = () => { hold = false; };
  for (const n of nodes) { n.addEventListener("focus", stop); n.addEventListener("blur", go); n.addEventListener("pointerenter", stop); n.addEventListener("pointerleave", go); }
  const blob = (x: number, y: number, r: number, t: number, wob: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const a = (i / 80) * 6.283;
      const k = 1 + wob * (Math.sin(a * 3 + t * 1.3) * 0.5 + Math.sin(a * 5 - t * 1.9) * 0.3 + Math.sin(a * 2 + t * 0.7) * 0.4);
      const method = i ? "lineTo" : "moveTo";
      ctx[method](x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
    }
    ctx.closePath();
  };
  return {
    set(k, v) { if (k === "select") selected = String(v); },
    pointer(x, y, inside) { px = x; py = y; near = inside; },
    frame({ t, dt, w, h, dpr }) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (typeof matchMedia === "function" && !matchMedia("(min-width: 48rem)").matches) { for (const n of nodes) n.style.removeProperty("translate"); return; } // narrow screens: a plain list
      if (!hold) phase += dt * 0.008;
      const p = palette(), a: Vec3 = p.dark ? [140, 130, 255] : p.a;
      const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.17;
      const places = orbitLayout(nodes.length, Math.max(0, w / 2 - 84), Math.max(0, h / 2 - 40), phase);
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(a, 0.16);
      ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(0, w / 2 - 84), Math.max(0, h / 2 - 40), 0, 0, 6.283); ctx.stroke();
      places.forEach((q, i) => {
        const el = nodes[i]!, on = el.dataset.kxmNode === selected;
        let x = cx + q.x, y = cy + q.y;
        if (near) { const dx = px - x, dy = py - y, d = Math.hypot(dx, dy); if (d < 140) { x += dx * 0.08 * (1 - d / 140); y += dy * 0.08 * (1 - d / 140); } }
        ctx.strokeStyle = rgba(on ? p.c : a, on ? 0.9 : 0.22); ctx.lineWidth = on ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo((cx + x) / 2 + Math.sin(t * 0.8 + i) * 14, (cy + y) / 2 + Math.cos(t * 0.8 + i) * 14, x, y); ctx.stroke();
        const run = (t * (on ? 0.55 : 0.28) + i / places.length) % 1;
        ctx.fillStyle = rgba(on ? p.c : a, 0.8);
        ctx.beginPath(); ctx.arc(cx + (x - cx) * run, cy + (y - cy) * run, on ? 3.2 : 2, 0, 6.283); ctx.fill();
        el.style.setProperty("translate", `${Math.round(x - cx)}px ${Math.round(y - cy)}px`);
      });
      const halo = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 2.1);
      halo.addColorStop(0, rgba(a, 0.28)); halo.addColorStop(1, rgba(a, 0));
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R * 2.1, 0, 6.283); ctx.fill();
      const body = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R * 1.1);
      body.addColorStop(0, rgba(mix(a, [255, 255, 255], 0.75))); body.addColorStop(0.45, rgba(a)); body.addColorStop(1, rgba(mix(a, p.b, 0.7)));
      ctx.fillStyle = body; blob(cx, cy, R, t, 0.045); ctx.fill();
      ctx.strokeStyle = rgba([255, 255, 255], 0.4); ctx.lineWidth = 1.5; blob(cx, cy, R * 0.82, t + 2, 0.07); ctx.stroke();
    },
    dispose() { for (const n of nodes) { n.removeEventListener("focus", stop); n.removeEventListener("blur", go); n.removeEventListener("pointerenter", stop); n.removeEventListener("pointerleave", go); n.style.removeProperty("translate"); } },
  };
};
