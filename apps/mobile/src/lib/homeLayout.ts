// The person's own arrangement of the home screen (order, hide, restore defaults), on the shared dashboard engine (ADR-112).
// It holds section ids and flags only, never record data, and is kept on this phone per signed-in person (there is no layout API to sync it).
import { useCallback, useEffect, useMemo, useState } from "react";
import { createRegistry, defaultLayout, move, ordered, resolveLayout, type DashboardLayout, type DashboardTemplate, type Registry } from "@/lib/dashboard-engine";
import { prefs } from "@/lib/storage";

export interface HomeSection {
  id: string;
  /** Needed to see the section at all (e.g. a signed-in product). */
  capability?: string;
  /** Can be moved but never hidden. */
  mandatory?: boolean;
}
const BP = "narrow" as const;
const CONTEXT = "home";

export function homeModel(sections: readonly HomeSection[], capabilities: ReadonlySet<string>) {
  const registry: Registry = createRegistry(sections.map((s) => ({ typeId: s.id, version: 1, titleKey: s.id, category: CONTEXT, supportedContexts: [CONTEXT], requiredCapabilities: s.capability ? [s.capability] : [], allowedSizes: ["m"], defaultSize: "m", mandatory: s.mandatory })));
  const template: DashboardTemplate = { templateId: "home-default", version: 1, dashboardId: CONTEXT, widgets: sections.map((s) => ({ typeId: s.id, instanceId: s.id })) };
  return { registry, template, who: { context: CONTEXT, capabilities } };
}
export type HomeModel = ReturnType<typeof homeModel>;

/** The layout to show for what was saved. A section the saved copy has never seen (a product signed in later, a new one in an update) is added at the end. */
export function layoutFor(m: HomeModel, saved: unknown): DashboardLayout {
  const { layout } = resolveLayout(m.registry, m.template, m.who, saved);
  const missing = defaultLayout(m.registry, m.template, m.who).instances.filter((d) => !layout.instances.some((x) => x.typeId === d.typeId));
  return missing.length ? { ...layout, instances: [...layout.instances, ...missing], ...(layout.orders?.[BP] ? { orders: { [BP]: [...layout.orders[BP]!, ...missing.map((x) => x.instanceId)] } } : {}) } : layout;
}

/** One step up (-1) or down (+1) among all sections, hidden ones included, so what the editor shows is the real order. */
export function shift(layout: DashboardLayout, id: string, by: -1 | 1): DashboardLayout {
  const all = ordered(layout, BP).map((x) => x.instanceId);
  const from = all.indexOf(id), to = from + by;
  if (from < 0 || to < 0 || to >= all.length) return layout;
  const unhidden = { ...layout, instances: layout.instances.map((x) => ({ ...x, hidden: false })) };
  const hidden = new Set(layout.instances.filter((x) => x.hidden).map((x) => x.instanceId));
  const moved = move(unhidden, BP, id, to);
  return { ...moved, instances: moved.instances.map((x) => ({ ...x, hidden: hidden.has(x.instanceId) })) };
}

export function setHidden(m: HomeModel, layout: DashboardLayout, id: string, hidden: boolean): DashboardLayout {
  if (hidden && m.registry.get(id)?.mandatory) return layout;
  return { ...layout, instances: layout.instances.map((x) => (x.instanceId === id ? { ...x, hidden } : x)) };
}

export const storageKey = (owner: string) => `kx-home-layout:v1:${owner}`;

export function useHomeLayout(owner: string, sections: readonly HomeSection[], capabilities: readonly string[]) {
  const caps = capabilities.join("|");
  const model = useMemo(() => homeModel(sections, new Set(caps ? caps.split("|") : [])), [sections, caps]);
  const [saved, setSaved] = useState<unknown>(null);
  useEffect(() => {
    let live = true;
    setSaved(null);
    void prefs.get(storageKey(owner)).then((raw) => { if (!live || !raw) return; try { setSaved(JSON.parse(raw)); } catch { /* unreadable: defaults */ } });
    return () => { live = false; };
  }, [owner]);
  const layout = useMemo(() => layoutFor(model, saved), [model, saved]);
  const commit = useCallback((next: DashboardLayout) => { setSaved(next); void prefs.set(storageKey(owner), JSON.stringify(next)); }, [owner]);
  const items = ordered(layout, BP);
  return {
    items: items.map((x) => ({ id: x.instanceId, hidden: x.hidden, mandatory: !!model.registry.get(x.typeId)?.mandatory })),
    visible: items.filter((x) => !x.hidden).map((x) => x.instanceId),
    up: (id: string) => commit(shift(layout, id, -1)),
    down: (id: string) => commit(shift(layout, id, 1)),
    toggle: (id: string) => commit(setHidden(model, layout, id, !items.find((x) => x.instanceId === id)?.hidden)),
    restore: () => commit(defaultLayout(model.registry, model.template, model.who)),
  };
}
export type HomeLayout = ReturnType<typeof useHomeLayout>;
