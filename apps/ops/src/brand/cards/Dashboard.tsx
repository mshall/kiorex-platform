// Dashboard view over dashboard-engine.ts: grid, edit mode, gallery, save with conflict handling. Every word comes from the caller.
// It renders no data of its own: `renderWidget` supplies each tile (a Card), with its own loading, empty, error and stale states.
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { add, addable, defaultLayout, isMandatory, move, remove, resize, resolveLayout, sizeAt, visible, type Breakpoint, type DashboardLayout, type DashboardTemplate, type Eligibility, type LayoutKey, type LayoutStore, type Registry, type Size, type WidgetDefinition, type WidgetInstance } from "./dashboard-engine";

export type DashboardLabels = {
  edit: string; save: string; cancel: string; undo: string; reset: string; add: string; search: string; noneToAdd: string; loading: string;
  loadFailed: string; saveFailed: string; conflict: string; changed: string; widgetFailed: string; required: string;
  drag: string; earlier: (title: string) => string; later: (title: string) => string; remove: (title: string) => string; size: (title: string) => string;
  sizes: Record<Size, string>; moved: (title: string, position: number, of: number) => string;
};

export type DashboardProps = {
  registry: Registry;
  template: DashboardTemplate;
  who: Eligibility;
  store: LayoutStore;
  storeKey: LayoutKey;
  labels: DashboardLabels;
  title: (definition: WidgetDefinition) => string;
  category: (key: string) => string;
  renderWidget: (instance: WidgetInstance, definition: WidgetDefinition, size: Size) => ReactNode;
};

const WIDTHS: Array<[Breakpoint, string]> = [["narrow", "(max-width: 560px)"], ["medium", "(max-width: 980px)"]];
function useBreakpoint(): Breakpoint {
  const read = () => (typeof window === "undefined" || !window.matchMedia ? "wide" : (WIDTHS.find(([, q]) => window.matchMedia(q).matches)?.[0] ?? "wide"));
  const [bp, set] = useState<Breakpoint>(read);
  useEffect(() => {
    if (!window.matchMedia) return;
    const lists = WIDTHS.map(([, q]) => window.matchMedia(q));
    const on = () => set(read());
    lists.forEach((m) => m.addEventListener?.("change", on));
    return () => lists.forEach((m) => m.removeEventListener?.("change", on));
  }, []);
  return bp;
}

/** One failing widget shows its own message; the rest of the dashboard stays. */
class Isolate extends Component<{ message: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <section className="kc-card kc-static"><p className="kc-error" role="alert">{this.props.message}</p></section> : this.props.children; }
}

/** A change of person, tenant, context or template remounts, so nothing from the previous scope stays on screen. */
export function Dashboard(props: DashboardProps) {
  const { storeKey: k, who, template } = props;
  return <Scoped key={JSON.stringify([k, who.context, [...who.capabilities].sort(), template.templateId, template.version])} {...props} />;
}

type Loaded = { saved: DashboardLayout; revision: string | null; dropped: boolean };

function Scoped({ registry, template, who, store, storeKey, labels, title, category, renderWidget }: DashboardProps) {
  const bp = useBreakpoint();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [history, setHistory] = useState<DashboardLayout[] | null>(null); // null: not editing; last item is the draft
  const [problem, setProblem] = useState<"load" | "save" | "conflict" | null>(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [said, say] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);

  const apply = useCallback((row: { layout: unknown; revision: string } | null) => {
    const r = resolveLayout(registry, template, who, row?.layout ?? null);
    setLoaded({ saved: r.layout, revision: row?.revision || null, dropped: r.notices.length > 0 });
  }, [registry, template, who]);

  const done = useRef(false);
  useEffect(() => {
    let live = true;
    if (done.current) return;
    store.load(storeKey).then(
      (row) => { if (live) { done.current = true; apply(row); } },
      // a failed load still shows the default, so mandatory widgets are never missing; saving stays off until it loads
      () => { if (live) { setProblem("load"); setLoaded({ saved: defaultLayout(registry, template, who), revision: null, dropped: false }); } },
    );
    return () => { live = false; };
  }, [apply, registry, store, storeKey, template, who]);

  if (!loaded) return <div className="kc-dash" role="status"><div className="kc-skeleton" /><span className="kc-sr">{labels.loading}</span></div>;

  const editing = history !== null;
  const layout = history ? history[history.length - 1] : loaded.saved;
  const shown = visible(layout, bp);
  const change = (next: DashboardLayout) => { if (next !== layout) setHistory((h) => [...(h ?? []), next].slice(-30)); };
  const moveTo = (x: WidgetInstance, index: number) => {
    const next = move(layout, bp, x.instanceId, index);
    if (next === layout) return;
    change(next);
    say(labels.moved(title(registry.get(x.typeId)!), index + 1, shown.length));
  };

  const save = async () => {
    setSaving(true);
    setProblem(null);
    try {
      const r = await store.save(storeKey, layout, loaded.revision);
      if (r.ok) { setLoaded({ saved: layout, revision: r.revision, dropped: false }); setHistory(null); }
      else { apply(r); setHistory(null); setProblem("conflict"); }
    } catch {
      setProblem("save"); // the draft stays for another try
    } finally {
      setSaving(false);
    }
  };

  const offer = editing ? addable(registry, who, layout).filter((d) => title(d).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) : [];

  return (
    <div className={editing ? "kc-dash kc-editing" : "kc-dash"}>
      <div className="kc-toolbar">
        {history ? (
          <>
            <button type="button" className="kc-btn" disabled={history.length < 2} onClick={() => setHistory(history.slice(0, -1))}>{labels.undo}</button>
            <button type="button" className="kc-btn" onClick={() => change(defaultLayout(registry, template, who))}>{labels.reset}</button>
            <button type="button" className="kc-btn" onClick={() => { setHistory(null); setProblem(null); }}>{labels.cancel}</button>
            <button type="button" className="kc-btn kc-btn--primary" disabled={saving} onClick={save}>{labels.save}</button>
          </>
        ) : (
          <button type="button" className="kc-btn" disabled={problem === "load"} onClick={() => { setHistory([loaded.saved]); setProblem(null); }}>{labels.edit}</button>
        )}
      </div>
      {problem && <p className="kc-notice" role="alert">{problem === "load" ? labels.loadFailed : problem === "save" ? labels.saveFailed : labels.conflict}</p>}
      {loaded.dropped && <p className="kc-notice" role="status">{labels.changed}</p>}
      <span className="kc-sr" aria-live="polite">{said}</span>

      <ul className="kc-grid">
        {shown.map((x, i) => {
          const d = registry.get(x.typeId)!;
          const size = sizeAt(x, bp);
          const name = title(d);
          return (
            <li key={x.instanceId} className={`kc-cell kc-cell--${size}`}
              onDragOver={editing ? (e) => e.preventDefault() : undefined}
              onDrop={editing ? (e) => { e.preventDefault(); const from = shown.find((s) => s.instanceId === dragging); if (from) moveTo(from, i); setDragging(null); } : undefined}>
              {editing && (
                <div className="kc-cell-tools">
                  <span className="kc-btn kc-handle" draggable title={labels.drag} aria-hidden="true" onDragStart={(e) => { setDragging(x.instanceId); e.dataTransfer.setData("text/plain", x.instanceId); }}>⠿</span>
                  <button type="button" className="kc-btn" aria-label={labels.earlier(name)} disabled={i === 0} onClick={() => moveTo(x, i - 1)}>↑</button>
                  <button type="button" className="kc-btn" aria-label={labels.later(name)} disabled={i === shown.length - 1} onClick={() => moveTo(x, i + 1)}>↓</button>
                  {d.allowedSizes.length > 1 && (
                    <select className="kc-select" aria-label={labels.size(name)} value={size} onChange={(e) => change(resize(registry, layout, bp, x.instanceId, e.target.value as Size))}>
                      {d.allowedSizes.map((s) => <option key={s} value={s}>{labels.sizes[s]}</option>)}
                    </select>
                  )}
                  {isMandatory(d, template)
                    ? <span className="kc-chip kc-chip--quiet">{labels.required}</span>
                    : <button type="button" className="kc-btn" aria-label={labels.remove(name)} onClick={() => change(remove(registry, template, layout, x.instanceId))}>×</button>}
                </div>
              )}
              <Isolate message={labels.widgetFailed}>{renderWidget(x, d, size)}</Isolate>
            </li>
          );
        })}
      </ul>

      {editing && (
        <section aria-label={labels.add}>
          <input className="kc-input" type="search" aria-label={labels.search} placeholder={labels.search} value={query} onChange={(e) => setQuery(e.target.value)} />
          {offer.length === 0 ? <p className="kc-sub">{labels.noneToAdd}</p> : (
            <ul className="kc-gallery">
              {offer.map((d) => (
                <li key={d.typeId}><button type="button" className="kc-btn" onClick={() => change(add(registry, who, layout, d.typeId))}>+ {title(d)} <span className="kc-tag">{category(d.category)}</span></button></li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
