// Small DOM behaviours shared by both products: pointer tilt, the scripted assistant demo, and the demo workflow board. All content is the page's own.
import { reducedMotion } from "./runtime";

const fine = () => typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches;

/** Tilts `el` toward the pointer (fine pointers only, never with reduced motion). */
export function tilt(el: HTMLElement, degrees = 5): () => void {
  if (reducedMotion() || !fine()) return () => {};
  const area = el.parentElement ?? el;
  const move = (e: PointerEvent) => {
    const r = area.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("transform", `perspective(1100px) rotateX(${(-y * degrees).toFixed(2)}deg) rotateY(${(x * degrees).toFixed(2)}deg)`);
  };
  const leave = () => el.style.removeProperty("transform");
  area.addEventListener("pointermove", move); area.addEventListener("pointerleave", leave);
  return () => { area.removeEventListener("pointermove", move); area.removeEventListener("pointerleave", leave); leave(); };
}

export type AssistantState = "idle" | "listen" | "think" | "respond";
const STEPS: { state: AssistantState; ms: number }[] = [{ state: "listen", ms: 1800 }, { state: "think", ms: 1600 }, { state: "respond", ms: 3200 }];

/** Plays a scripted exchange once when seen. Lines are `[data-kxm-line="listen|think|respond"]` inside `root`; they are all readable without JS.
 *  Controls inside root: [data-kxm-replay], [data-kxm-skip]. */
export function assistantDemo(root: HTMLElement, onState: (s: AssistantState) => void): () => void {
  const lines = [...root.querySelectorAll<HTMLElement>("[data-kxm-line]")];
  let timers: number[] = [];
  const clear = () => { for (const id of timers) window.clearTimeout(id); timers = []; };
  const showAll = () => { clear(); for (const l of lines) l.removeAttribute("data-pending"); root.dataset.state = "idle"; onState("idle"); };
  const play = () => {
    if (reducedMotion()) return showAll();
    clear();
    for (const l of lines) l.setAttribute("data-pending", "");
    let at = 200;
    for (const step of STEPS) {
      timers.push(window.setTimeout(() => {
        root.dataset.state = step.state; onState(step.state);
        for (const l of lines) if (l.dataset.kxmLine === step.state) l.removeAttribute("data-pending");
      }, at));
      at += step.ms;
    }
    timers.push(window.setTimeout(showAll, at));
  };
  const replay = root.querySelector<HTMLElement>("[data-kxm-replay]"), skip = root.querySelector<HTMLElement>("[data-kxm-skip]");
  replay?.addEventListener("click", play); skip?.addEventListener("click", showAll);
  let io: IntersectionObserver | undefined;
  if (typeof IntersectionObserver === "function" && !reducedMotion()) {
    io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io!.disconnect(); play(); } }, { threshold: 0.35 });
    io.observe(root);
  }
  return () => { clear(); io?.disconnect(); replay?.removeEventListener("click", play); skip?.removeEventListener("click", showAll); };
}

/** Demo workflow board: columns `[data-kxm-col]` holding `[data-kxm-card]` items. The [data-kxm-advance] button moves one card to the next stage with a
 *  FLIP animation; when every card is in the last column it starts over. Nothing is sent anywhere. `announce` receives (cardLabel, columnLabel). */
export function demoBoard(root: HTMLElement, announce?: (card: string, column: string) => void): () => void {
  const cols = [...root.querySelectorAll<HTMLElement>("[data-kxm-col]")];
  const lists = cols.map((c) => c.querySelector<HTMLElement>("ul") ?? c);
  const home = lists.map((l) => [...l.children] as HTMLElement[]);
  const button = root.querySelector<HTMLElement>("[data-kxm-advance]");
  const live = root.querySelector<HTMLElement>("[data-kxm-live]");
  const step = () => {
    const cards = [...root.querySelectorAll<HTMLElement>("[data-kxm-card]")];
    const before = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
    let from = -1;
    for (let i = lists.length - 2; i >= 0; i--) if (lists[i]!.children.length) { from = i; break; }
    let moved: HTMLElement | null = null;
    if (from < 0) home.forEach((items, i) => items.forEach((c) => lists[i]!.append(c)));
    else { moved = lists[from]!.firstElementChild as HTMLElement; lists[from + 1]!.append(moved); }
    if (!reducedMotion()) for (const c of cards) {
      const a = before.get(c)!, b = c.getBoundingClientRect();
      if (typeof c.animate === "function" && (a.left !== b.left || a.top !== b.top)) c.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.33,1,.68,1)" });
    }
    if (moved) {
      const name = moved.dataset.kxmCard || moved.textContent?.trim() || "", col = cols[from + 1]!.dataset.kxmCol ?? "";
      if (live) live.textContent = `${name}: ${col}`;
      announce?.(name, col);
    }
  };
  button?.addEventListener("click", step);
  return () => button?.removeEventListener("click", step);
}
