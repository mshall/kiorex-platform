import { useEffect, useRef, useState, type ReactNode } from "react";
import { loadPremium } from "@/lib/premium-loader.mjs";

/** A licensed visual from the private @kiorex/premium package. Nothing of it is in this repository: the deploy copies the compiled build
 * under /premium/. Where it is absent (CI, local) or cannot run, the children (the page's own visual) stay. `options` must be memoised. A host with no height is never seen as near when its parent clips it (the hero): pass a `className` that gives it a box. */
export function Premium({ family, options, children, className }: { family: string; options: Record<string, unknown>; children: ReactNode; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let gone = false;
    let handle: { dispose(): void } | null = null;
    const node = host.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    // the modules are heavy: fetch only when the section is close
    const near = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      near.disconnect();
      void loadPremium(family).then((mod) => {
        if (gone || !mod) return;
        handle = mod.mount(node, options);
        if (handle) setLive(true);
      });
    }, { rootMargin: "300px" });
    near.observe(node);
    return () => { gone = true; near.disconnect(); handle?.dispose(); setLive(false); };
  }, [family, options]);
  return (
    <>
      <div ref={host} data-premium={family} data-live={live} className={className} />
      {live ? null : children}
    </>
  );
}
