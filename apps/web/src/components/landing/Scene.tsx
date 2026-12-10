import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import type { SceneController, SceneName } from "@/marketing";
import { cn } from "@/lib/utils";

/** One marketing scene (src/marketing). The kit is loaded lazily after the content; without JS, WebGL or canvas the CSS poster and the children stay. */
export function Scene({ name, className, children, controller, form }: { name: SceneName; form?: "figure"; className?: string; children?: ReactNode; controller?: RefObject<SceneController | null> }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let scene: SceneController | undefined, gone = false;
    void import("@/marketing").then(({ mountScene }) => {
      if (gone || !host.current) return;
      scene = mountScene(host.current, name);
      if (controller) controller.current = scene;
    });
    return () => { gone = true; scene?.dispose(); if (controller) controller.current = null; };
  }, [name, controller]);
  return <div ref={host} data-kxm-form={form} className={cn("kxm-scene", `kxm-${name}`, className)}>{children}</div>;
}
