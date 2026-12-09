// Product-agnostic dashboard engine: registry, templates, layouts. Pure functions, no DOM, no data fetching.
// A layout holds ids, sizes and allow-listed option values only: never record data. The server must re-check every id and capability;
// filtering here is presentation, not security. Vendored: edit _brand/cards, not the copy.

export const SIZES = ["s", "m", "l", "t", "xl"] as const;
export type Size = (typeof SIZES)[number];
export type Breakpoint = "wide" | "medium" | "narrow";
export type Option = string | number | boolean;

export interface WidgetDefinition {
  typeId: string;
  version: number;
  titleKey: string;
  category: string;
  supportedContexts: readonly string[];
  requiredCapabilities: readonly string[];
  allowedSizes: readonly Size[];
  defaultSize: Size;
  /** Urgent clinical, safety or compliance content: always shown, never removable. */
  mandatory?: boolean;
  /** More than one instance may be added. */
  multiple?: boolean;
  /** The only configuration a layout may carry: each key with its allowed values (first is the default). */
  options?: Readonly<Record<string, readonly Option[]>>;
  /** Earlier typeIds of this widget, so saved layouts survive a rename. */
  renamedFrom?: readonly string[];
}

export interface WidgetInstance {
  instanceId: string;
  typeId: string;
  schemaVersion: number;
  size: Size;
  sizes?: Partial<Record<Breakpoint, Size>>;
  options?: Record<string, Option>;
  hidden: boolean;
}

export interface DashboardLayout {
  schemaVersion: 1;
  templateId: string;
  templateVersion: number;
  dashboardId: string;
  instances: WidgetInstance[];
  /** Instance ids per breakpoint, where the user arranged one differently. */
  orders?: Partial<Record<Breakpoint, string[]>>;
}

export interface DashboardTemplate {
  templateId: string;
  version: number;
  dashboardId: string;
  widgets: ReadonlyArray<{ typeId: string; instanceId?: string; size?: Size; options?: Record<string, Option> }>;
  /** typeIds this template pins in addition to definitions marked mandatory. */
  mandatory?: readonly string[];
}

export interface Eligibility {
  context: string;
  capabilities: ReadonlySet<string>;
}

export type Registry = ReadonlyMap<string, WidgetDefinition>;
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
const MAX_INSTANCES = 60;

export function createRegistry(definitions: readonly WidgetDefinition[]): Registry {
  const map = new Map<string, WidgetDefinition>();
  const taken = new Set<string>();
  for (const d of definitions) {
    for (const id of [d.typeId, ...(d.renamedFrom ?? [])]) {
      if (!ID.test(id)) throw new Error(`widget id not valid: ${id}`);
      if (taken.has(id)) throw new Error(`widget id registered twice: ${id}`);
      taken.add(id);
    }
    if (!d.allowedSizes.includes(d.defaultSize) || d.allowedSizes.some((s) => !SIZES.includes(s))) throw new Error(`widget sizes not valid: ${d.typeId}`);
    if (Object.values(d.options ?? {}).some((v) => v.length === 0)) throw new Error(`widget option without values: ${d.typeId}`);
    map.set(d.typeId, d);
  }
  return map;
}

const find = (registry: Registry, typeId: string) => registry.get(typeId) ?? [...registry.values()].find((d) => d.renamedFrom?.includes(typeId));
export const isEligible = (d: WidgetDefinition, e: Eligibility) => d.supportedContexts.includes(e.context) && d.requiredCapabilities.every((c) => e.capabilities.has(c));
export const isMandatory = (d: WidgetDefinition, template: DashboardTemplate) => d.mandatory === true || (template.mandatory ?? []).includes(d.typeId);

function cleanOptions(d: WidgetDefinition, raw: unknown): Record<string, Option> | undefined {
  if (!d.options) return undefined;
  const given = (raw ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(d.options).map(([k, allowed]) => [k, allowed.includes(given[k] as Option) ? (given[k] as Option) : allowed[0]]));
}
const cleanSize = (d: WidgetDefinition, raw: unknown, fallback: Size = d.defaultSize): Size => (d.allowedSizes.includes(raw as Size) ? (raw as Size) : fallback);

function instance(d: WidgetDefinition, instanceId: string, raw: { size?: unknown; sizes?: unknown; options?: unknown; hidden?: unknown }, fallback?: Size): WidgetInstance {
  const sizes = Object.fromEntries(Object.entries((raw.sizes ?? {}) as Record<string, unknown>).filter(([bp, s]) => ["wide", "medium", "narrow"].includes(bp) && d.allowedSizes.includes(s as Size))) as Partial<Record<Breakpoint, Size>>;
  const options = cleanOptions(d, raw.options);
  return { instanceId, typeId: d.typeId, schemaVersion: d.version, size: cleanSize(d, raw.size, fallback), ...(Object.keys(sizes).length ? { sizes } : {}), ...(options ? { options } : {}), hidden: raw.hidden === true };
}

export function defaultLayout(registry: Registry, template: DashboardTemplate, who: Eligibility): DashboardLayout {
  const instances: WidgetInstance[] = [];
  template.widgets.forEach((w, i) => {
    const d = find(registry, w.typeId);
    if (d && isEligible(d, who)) instances.push(instance(d, w.instanceId ?? `${d.typeId}-${i + 1}`, w, cleanSize(d, w.size)));
  });
  return withMandatory(registry, template, who, { schemaVersion: 1, templateId: template.templateId, templateVersion: template.version, dashboardId: template.dashboardId, instances });
}

function withMandatory(registry: Registry, template: DashboardTemplate, who: Eligibility, layout: DashboardLayout): DashboardLayout {
  const instances = layout.instances.map((x) => (isMandatory(registry.get(x.typeId)!, template) ? { ...x, hidden: false } : x));
  const missing = [...registry.values()].filter((d) => isMandatory(d, template) && isEligible(d, who) && !instances.some((x) => x.typeId === d.typeId));
  return { ...layout, instances: [...missing.map((d) => instance(d, `${d.typeId}-required`, {})), ...instances] };
}

export type Notice = "reset-invalid" | "dropped-unavailable";

/** The layout to show: the saved one made safe for this registry, template and person; the template default when it cannot be trusted. */
export function resolveLayout(registry: Registry, template: DashboardTemplate, who: Eligibility, saved: unknown): { layout: DashboardLayout; notices: Notice[] } {
  const fresh = () => defaultLayout(registry, template, who);
  if (saved === null || saved === undefined) return { layout: fresh(), notices: [] };
  const s = saved as Partial<DashboardLayout>;
  if (typeof s !== "object" || s.schemaVersion !== 1 || s.dashboardId !== template.dashboardId || s.templateId !== template.templateId || !Array.isArray(s.instances) || s.instances.length > MAX_INSTANCES)
    return { layout: fresh(), notices: ["reset-invalid"] };

  const instances: WidgetInstance[] = [];
  const seen = new Set<string>();
  let dropped = false;
  for (const raw of s.instances as Array<Partial<WidgetInstance>>) {
    const d = raw && typeof raw.typeId === "string" ? find(registry, raw.typeId) : undefined;
    const id = raw?.instanceId;
    if (!d || !isEligible(d, who) || typeof id !== "string" || !ID.test(id) || seen.has(id) || (!d.multiple && instances.some((x) => x.typeId === d.typeId))) { dropped = true; continue; }
    seen.add(id);
    instances.push(instance(d, id, raw));
  }
  // a newer template adds its new widgets at the end; ones the user removed are still listed as hidden, so they stay removed
  if ((s.templateVersion ?? 0) < template.version)
    for (const w of fresh().instances) if (!instances.some((x) => x.typeId === w.typeId) && !seen.has(w.instanceId)) instances.push(w);

  const orders = Object.fromEntries(Object.entries(s.orders ?? {}).filter(([bp, o]) => ["wide", "medium", "narrow"].includes(bp) && Array.isArray(o)).map(([bp, o]) => [bp, (o as string[]).filter((id) => instances.some((x) => x.instanceId === id))]));
  const layout: DashboardLayout = { schemaVersion: 1, templateId: template.templateId, templateVersion: template.version, dashboardId: template.dashboardId, instances, ...(Object.keys(orders).length ? { orders } : {}) };
  return { layout: withMandatory(registry, template, who, layout), notices: dropped ? ["dropped-unavailable"] : [] };
}

/** Every instance in reading order for a breakpoint; ids the saved order does not know come last. */
export function ordered(layout: DashboardLayout, bp: Breakpoint): WidgetInstance[] {
  const order = layout.orders?.[bp];
  if (!order) return layout.instances;
  const at = (x: WidgetInstance) => { const i = order.indexOf(x.instanceId); return i < 0 ? order.length : i; };
  return [...layout.instances].sort((a, b) => at(a) - at(b));
}
export const visible = (layout: DashboardLayout, bp: Breakpoint) => ordered(layout, bp).filter((x) => !x.hidden);
export const sizeAt = (x: WidgetInstance, bp: Breakpoint): Size => x.sizes?.[bp] ?? x.size;

/** Move a visible widget to a position among the visible ones, for one breakpoint. */
export function move(layout: DashboardLayout, bp: Breakpoint, instanceId: string, toIndex: number): DashboardLayout {
  const shown = visible(layout, bp).map((x) => x.instanceId);
  const from = shown.indexOf(instanceId);
  const to = Math.max(0, Math.min(shown.length - 1, toIndex));
  if (from < 0 || from === to) return layout;
  shown.splice(to, 0, ...shown.splice(from, 1));
  const hidden = ordered(layout, bp).filter((x) => x.hidden).map((x) => x.instanceId);
  return { ...layout, orders: { ...layout.orders, [bp]: [...shown, ...hidden] } };
}

const patch = (layout: DashboardLayout, instanceId: string, change: (x: WidgetInstance) => WidgetInstance) => ({ ...layout, instances: layout.instances.map((x) => (x.instanceId === instanceId ? change(x) : x)) });

export function resize(registry: Registry, layout: DashboardLayout, bp: Breakpoint, instanceId: string, size: Size): DashboardLayout {
  const x = layout.instances.find((i) => i.instanceId === instanceId);
  if (!x || !registry.get(x.typeId)?.allowedSizes.includes(size)) return layout;
  return patch(layout, instanceId, (i) => ({ ...i, sizes: { ...i.sizes, [bp]: size } }));
}

/** Hide a widget. A mandatory one stays. This never deletes any record: it is a display preference. */
export function remove(registry: Registry, template: DashboardTemplate, layout: DashboardLayout, instanceId: string): DashboardLayout {
  const x = layout.instances.find((i) => i.instanceId === instanceId);
  const d = x && registry.get(x.typeId);
  return !d || isMandatory(d, template) ? layout : patch(layout, instanceId, (i) => ({ ...i, hidden: true }));
}

/** What the gallery can offer: eligible widgets not on screen (or allowed more than once). */
export function addable(registry: Registry, who: Eligibility, layout: DashboardLayout): WidgetDefinition[] {
  return [...registry.values()].filter((d) => isEligible(d, who) && (d.multiple || !layout.instances.some((x) => x.typeId === d.typeId && !x.hidden)));
}

export function add(registry: Registry, who: Eligibility, layout: DashboardLayout, typeId: string): DashboardLayout {
  const d = registry.get(typeId);
  if (!d || !addable(registry, who, layout).includes(d)) return layout;
  const hidden = layout.instances.find((x) => x.typeId === typeId && x.hidden);
  if (hidden) return patch(layout, hidden.instanceId, (i) => ({ ...i, hidden: false }));
  if (layout.instances.length >= MAX_INSTANCES) return layout;
  let n = 1;
  while (layout.instances.some((x) => x.instanceId === `${typeId}-${n}`)) n++;
  return { ...layout, instances: [...layout.instances, instance(d, `${typeId}-${n}`, {})] };
}

/** The signed-in person and tenant come from the server session, never from this key. */
export interface LayoutKey { product: string; dashboardId: string; context: string; tenantId?: string }
export type SaveResult = { ok: true; revision: string } | { ok: false; conflict: true; layout: unknown; revision: string };
export interface LayoutStore {
  load(key: LayoutKey): Promise<{ layout: unknown; revision: string } | null>;
  /** `expected` is the revision that was edited, null for a first save. */
  save(key: LayoutKey, layout: DashboardLayout, expected: string | null): Promise<SaveResult>;
}

/** Reference store for tests and previews; products implement LayoutStore on their authenticated preference API. */
export function createMemoryStore(): LayoutStore {
  const rows = new Map<string, { layout: DashboardLayout; revision: string }>();
  const k = (key: LayoutKey) => JSON.stringify([key.tenantId ?? "", key.product, key.dashboardId, key.context]);
  let n = 0;
  return {
    async load(key) { const r = rows.get(k(key)); return r ? structuredClone(r) : null; },
    async save(key, layout, expected) {
      const r = rows.get(k(key));
      if ((r?.revision ?? null) !== expected) return { ok: false, conflict: true, layout: r ? structuredClone(r.layout) : null, revision: r?.revision ?? "" };
      const revision = `r${++n}`;
      rows.set(k(key), { layout: structuredClone(layout), revision });
      return { ok: true, revision };
    },
  };
}
