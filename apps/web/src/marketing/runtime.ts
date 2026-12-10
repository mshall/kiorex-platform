// Scene lifecycle shared by every marketing effect: lazy mount, one RAF loop, one heavy scene drawn at a time, pause when offscreen or hidden,
// a single still frame for reduced motion / data saver, adaptive resolution, theme changes, context loss, full dispose. No dependencies.
import { parseColor, type Vec3 } from "./geometry";

export interface Palette { a: Vec3; b: Vec3; c: Vec3; ink: Vec3; paper: Vec3; dark: boolean }
export interface Frame { t: number; dt: number; w: number; h: number; dpr: number; still: boolean }
export interface SceneImpl {
  frame(f: Frame): void;
  resize?(w: number, h: number, dpr: number): void;
  theme?(): void;
  set?(key: string, value: string | number | boolean): void;
  pointer?(x: number, y: number, inside: boolean): void;
  dispose?(): void;
}
export interface SceneEnv { host: HTMLElement; canvas: HTMLCanvasElement; palette: () => Palette; /** coarse pointer or small screen */ low: boolean }
export type SceneFactory = (env: SceneEnv) => SceneImpl | null;
export interface SceneController { set(key: string, value: string | number | boolean): void; setPaused(paused: boolean): void; dispose(): void; readonly mode: () => "pending" | "live" | "still" | "fallback" }
export interface SceneOptions { heavy?: boolean; margin?: string }

interface Live { impl: SceneImpl; t: number; heavy: boolean; ratio: number; paused: boolean; draw: (dt: number, still: boolean) => void; still: boolean }
const live = new Set<Live>();
let raf = 0, last = 0, slow = 0, stalled = 0, scale = 1;

const media = (q: string) => typeof matchMedia === "function" && matchMedia(q).matches;
export const reducedMotion = () => media("(prefers-reduced-motion: reduce)");
const saveData = () => !!(navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData;

function tick(now: number) {
  raf = 0;
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  // adaptive resolution: a run of slow frames lowers the render scale once, never below 0.6
  slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 1);
  if (slow > 40 && scale > 0.6) { scale = Math.max(0.6, scale - 0.2); slow = 0; }
  // a device that cannot animate at all (20 fps or worse, repeatedly) keeps the last frame: decoration never blocks input
  stalled = dt >= 0.05 ? stalled + 1 : Math.max(0, stalled - 1);
  if (stalled > 8) for (const s of live) if (!s.still) { s.still = true; s.draw(0, true); } // end on the finished picture, not a half-formed one
  let heavy: Live | undefined;
  for (const s of live) if (s.heavy && !s.paused && !s.still && s.ratio > (heavy?.ratio ?? 0)) heavy = s;
  let running = false;
  for (const s of live) {
    if (s.paused || s.still || s.ratio <= 0) continue;
    running = true;
    if (s.heavy && s !== heavy) continue;
    s.t += dt; s.draw(dt, false);
  }
  if (running && !document.hidden) raf = requestAnimationFrame(tick); else last = 0;
}
const wake = () => { if (!raf && typeof requestAnimationFrame === "function" && !document.hidden) raf = requestAnimationFrame(tick); };

/** Decoration never competes with the page's own loading: mount once it has loaded and the main thread is idle. */
function afterLoad(fn: () => void) {
  const idle = () => (typeof requestIdleCallback === "function" ? requestIdleCallback(() => fn(), { timeout: 1500 }) : setTimeout(fn, 200));
  if (typeof document === "undefined" || document.readyState === "complete") idle(); else addEventListener("load", idle, { once: true });
}

export function readPalette(el: Element): Palette {
  const css = getComputedStyle(el);
  const v = (n: string, f: Vec3) => parseColor(css.getPropertyValue(n), f);
  const paper = v("--kxm-paper", [244, 246, 252]);
  return { a: v("--kxm-a", [55, 48, 163]), b: v("--kxm-b", [3, 105, 161]), c: v("--kxm-c", [232, 115, 94]), ink: v("--kxm-ink", [20, 20, 22]), paper, dark: paper[0] + paper[1] + paper[2] < 384 };
}

/** Mounts a scene inside `host` once it is near the viewport. The host keeps its CSS poster until a first frame is drawn, and for good if the scene cannot run. */
export function createScene(host: HTMLElement, factory: SceneFactory, opts: SceneOptions = {}): SceneController {
  let impl: SceneImpl | null = null, state: Live | null = null, mode: "pending" | "live" | "still" | "fallback" = "pending", disposed = false, paused = false;
  const queued: [string, string | number | boolean][] = [];
  const cleanups: (() => void)[] = [];
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "kxm-canvas";
  let palette = readPalette(host);
  let w = 0, h = 0, dpr = 1;

  const fallback = () => { mode = "fallback"; host.dataset.kxm = "fallback"; canvas.remove(); if (state) live.delete(state); state = null; };
  const draw = (dt: number, still: boolean) => {
    if (!impl || !state || w < 2 || h < 2) return;
    try { impl.frame({ t: still ? 6 : state.t, dt, w, h, dpr, still }); } catch { fallback(); }
  };
  const resize = () => {
    const r = host.getBoundingClientRect();
    w = Math.round(r.width); h = Math.round(r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5) * scale;
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
    impl?.resize?.(w, h, dpr);
    draw(0.016, !!state?.still);
  };
  const start = () => {
    if (impl || disposed || mode === "fallback") return;
    host.prepend(canvas);
    const low = media("(pointer: coarse)") || window.innerWidth < 640;
    try { impl = factory({ host, canvas, palette: () => palette, low }); } catch { impl = null; }
    if (!impl) { fallback(); return; }
    const still = reducedMotion() || saveData();
    state = { impl, t: 0, heavy: !!opts.heavy, ratio: 1, paused, draw, still };
    live.add(state);
    mode = still ? "still" : "live";
    for (const [k, v] of queued) impl.set?.(k, v);
    resize();
    host.dataset.kxm = mode;
    if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(() => resize()); ro.observe(host); cleanups.push(() => ro.disconnect()); }
    if (typeof IntersectionObserver === "function") {
      const vis = new IntersectionObserver((es) => { for (const e of es) if (state) { state.ratio = e.isIntersecting ? Math.max(0.001, e.intersectionRect.height / Math.max(1, window.innerHeight)) : 0; } wake(); }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
      vis.observe(host); cleanups.push(() => vis.disconnect());
    }
    const move = (e: PointerEvent) => { const r = host.getBoundingClientRect(); impl?.pointer?.(e.clientX - r.left, e.clientY - r.top, true); };
    const leave = () => impl?.pointer?.(0, 0, false);
    if (!still && media("(pointer: fine)")) { host.addEventListener("pointermove", move); host.addEventListener("pointerleave", leave); cleanups.push(() => { host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); }); }
    const lost = (e: Event) => { e.preventDefault(); fallback(); };
    canvas.addEventListener("webglcontextlost", lost); cleanups.push(() => canvas.removeEventListener("webglcontextlost", lost));
    const onVis = () => { if (!document.hidden) wake(); };
    document.addEventListener("visibilitychange", onVis); cleanups.push(() => document.removeEventListener("visibilitychange", onVis));
    if (typeof MutationObserver === "function") {
      const mo = new MutationObserver(() => { palette = readPalette(host); impl?.theme?.(); draw(0.016, !!state?.still); });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "dir"] }); cleanups.push(() => mo.disconnect());
    }
    wake();
  };

  host.dataset.kxm = "pending"; // lets styles reserve a scene's layout before it mounts: no shift when it does
  if (typeof IntersectionObserver === "function") {
    const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { near.disconnect(); afterLoad(start); } }, { rootMargin: opts.margin ?? "200px 0px" });
    near.observe(host); cleanups.push(() => near.disconnect());
  } else { mode = "fallback"; host.dataset.kxm = "fallback"; }

  return {
    set(k, v) { if (impl) { impl.set?.(k, v); if (state?.still) draw(0.016, true); } else queued.push([k, v]); },
    setPaused(p) { paused = p; if (state) state.paused = p; if (!p) wake(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const c of cleanups.splice(0)) c();
      if (state) live.delete(state);
      state = null; impl?.dispose?.(); impl = null; canvas.remove(); delete host.dataset.kxm;
    },
    mode: () => mode,
  };
}

/** WebGL helper for full-canvas fragment shaders. Returns null when WebGL or the program is unavailable (the host keeps its poster). */
export function fragmentProgram(canvas: HTMLCanvasElement, fragment: string, uniforms: readonly string[]) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true });
  if (!gl) return null; // no GPU (software WebGL would block the main thread): keep the poster
  const info = gl.getExtension("WEBGL_debug_renderer_info"); // some software renderers do not report the caveat
  if (/swiftshader|llvmpipe|software/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) return null;
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = shader(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}");
  const fs = shader(gl.FRAGMENT_SHADER, fragment);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(uniforms.map((n) => [n, gl.getUniformLocation(prog, n)])) as Record<string, WebGLUniformLocation | null>;
  return {
    gl, u,
    draw() { gl.viewport(0, 0, canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    dispose() { gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs); gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
