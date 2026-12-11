import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSend } from "@/api/medicalTravel";
import { ApiError } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/kit";
import { CardSkeleton } from "@/components/states";

/** The currency a market's amounts are entered in. */
export const currencyOf = (market: string | null | undefined) => ({ EG: "EGP", SA: "SAR", AE: "AED", JO: "JOD", KW: "KWD", QA: "QAR" } as Record<string, string>)[market ?? ""] ?? "EGP";
export const useArabic = () => useTranslation().i18n.language?.startsWith("ar") ?? false;
export const nameOf = (x: { nameEn?: string; nameAr?: string } | null | undefined, ar: boolean) => (ar ? x?.nameAr : x?.nameEn) ?? "";
export const money = (minor: number | null | undefined, currency: string, ar: boolean) => (minor == null ? "—" : new Intl.NumberFormat(ar ? "ar-EG" : "en-GB", { style: "currency", currency }).format(minor / 100));
export const when = (iso: string | null | undefined, ar: boolean) => (iso ? new Intl.DateTimeFormat(ar ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "—");

/** Status codes are translated when we know them and shown as they are when we do not. */
export function useStatus() {
  const { t } = useTranslation();
  return (code: string | null | undefined) => (code ? t(`mt.status.${code}`, { defaultValue: code }) : "—");
}

export function ErrorLine({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : "ERROR";
  return <p role="alert" className="text-sm font-medium text-destructive" data-testid="mt-error">{t(`mt.error.${code}`, { defaultValue: t("mt.error.generic", { code }) })}</p>;
}

export interface Field {
  name: string;
  label: string;
  type?: "text" | "number" | "money" | "date" | "datetime" | "select" | "checkbox" | "list" | "email";
  options?: Array<[string, string]>;
  required?: boolean;
}

/** Turns the raw inputs into the API body: empty optional values are left out, money is entered in whole units. */
export function toBody(fields: Field[], values: Record<string, string>) {
  const body: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name] ?? (f.type === "select" && f.required ? f.options?.[0]?.[0] ?? "" : "");
    if (f.type === "checkbox") { body[f.name] = v === "on"; continue; }
    if (v === "") continue;
    body[f.name] = f.type === "number" ? Number(v) : f.type === "money" ? Math.round(Number(v) * 100) : f.type === "datetime" || f.type === "date" ? new Date(v).toISOString() : f.type === "list" ? v.split(/[,،]/).map((s) => s.trim()).filter(Boolean) : v;
  }
  return body;
}

const control = "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";

export function ActionForm({ fields, submit, path, method, extra, onDone, testId, children }: { fields: Field[]; submit: string; path: string; method?: "POST" | "PUT" | "PATCH"; extra?: Record<string, unknown>; onDone?: (r: Record<string, unknown>) => void; testId?: string; children?: ReactNode }) {
  const send = useSend();
  const [values, setValues] = useState<Record<string, string>>({});
  const set = (k: string, v: string) => setValues((p) => ({ ...p, [k]: v }));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate({ path, method, body: { ...toBody(fields, values), ...extra } }, { onSuccess: (r) => { setValues({}); onDone?.(r); } });
  };
  return (
    <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2" data-testid={testId}>
      {fields.map((f) => (
        <FormField key={f.name} label={f.label} required={f.required}>
          {f.type === "select" ? (
            <select className={control} name={f.name} required={f.required} value={values[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)}>
              {!f.required && <option value="">—</option>}
              {(f.options ?? []).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ) : f.type === "checkbox" ? (
            <input type="checkbox" name={f.name} className="h-5 w-5" checked={values[f.name] === "on"} onChange={(e) => set(f.name, e.target.checked ? "on" : "")} />
          ) : (
            <input className={control} name={f.name} required={f.required} dir="auto" min={f.type === "number" || f.type === "money" ? 0 : undefined} step={f.type === "money" ? "0.01" : undefined}
              type={f.type === "datetime" ? "datetime-local" : f.type === "money" ? "number" : f.type === "list" ? "text" : f.type ?? "text"} value={values[f.name] ?? ""} onChange={(e) => set(f.name, e.target.value)} />
          )}
        </FormField>
      ))}
      {children}
      <div className="space-y-2 sm:col-span-2">
        <Button type="submit" disabled={send.isPending}>{submit}</Button>
        <ErrorLine error={send.error} />
      </div>
    </form>
  );
}

export function ActionButton({ path, body, method, children, variant = "outline", testId }: { path: string; body?: unknown; method?: "POST" | "PUT" | "PATCH" | "DELETE"; children: ReactNode; variant?: "default" | "outline"; testId?: string }) {
  const send = useSend();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button size="sm" variant={variant} disabled={send.isPending} onClick={() => send.mutate({ path, body, method })} data-testid={testId}>{children}</Button>
      <ErrorLine error={send.error} />
    </span>
  );
}

export function Section({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section className="kx-card space-y-3 p-4" aria-label={title} data-testid={id}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function Rows<T extends { id: string }>({ query, empty, render }: { query: { data?: T[]; isLoading: boolean; error: unknown }; empty: string; render: (row: T) => ReactNode }) {
  if (query.isLoading) return <CardSkeleton rows={2} />;
  if (query.error) return <ErrorLine error={query.error} />;
  if (!query.data?.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return <ul className="divide-y">{query.data.map((r) => <li key={r.id} className="space-y-2 py-3 text-sm">{render(r)}</li>)}</ul>;
}

export function Tabs({ tabs, current, onChange }: { tabs: Array<[string, string]>; current: string; onChange: (k: string) => void }) {
  return (
    <div role="tablist" className="flex min-w-0 max-w-full flex-wrap gap-2 pb-1">
      {tabs.map(([k, label]) => (
        <button key={k} role="tab" type="button" aria-selected={current === k} onClick={() => onChange(k)} data-testid={`mt-tab-${k}`}
          className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm ${current === k ? "border-primary bg-primary text-primary-foreground" : "bg-card"}`}>{label}</button>
      ))}
    </div>
  );
}
