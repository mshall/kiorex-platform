import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useFacilityRules, useProActions, type FacilityRules } from "@/api/professional";
import { FormField } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "./shared";

const ZONE = "Africa/Cairo";
const toMinutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function Form({ orgRef, initial }: { orgRef: string; initial: FacilityRules }) {
  const { t, i18n } = useTranslation();
  const { saveRules } = useProActions();
  const [days, setDays] = useState(() => Array.from({ length: 7 }, (_, d) => {
    const h = initial.hours.find((x) => x.weekday === d);
    return { on: !!h, from: toTime(h?.startMinute ?? 480), to: toTime(h?.endMinute ?? 1200) };
  }));
  const [resources, setResources] = useState(initial.resources.map((r) => ({ resourceKey: r.resourceKey, capacity: String(r.capacity) })));
  const [onCall, setOnCall] = useState({ max: initial.onCall ? String(initial.onCall.maxMinutesPer7d / 60) : "", rest: initial.onCall ? String(initial.onCall.restAfterMinutes / 60) : "0" });
  // 7 January 2024 was a Sunday, matching weekday 0
  const dayName = (d: number) => new Intl.DateTimeFormat(i18n.language.startsWith("ar") ? "ar-EG" : "en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + d)));
  const setDay = (d: number, patch: Partial<(typeof days)[number]>) => setDays(days.map((r, i) => (i === d ? { ...r, ...patch } : r)));
  const save = () => saveRules.mutate({
    ref: orgRef,
    hours: days.flatMap((r, weekday) => (r.on ? [{ weekday, startMinute: toMinutes(r.from), endMinute: toMinutes(r.to), timezone: ZONE }] : [])),
    resources: resources.filter((r) => r.resourceKey).map((r) => ({ resourceKey: r.resourceKey, capacity: Number(r.capacity) || 1 })),
    onCall: Number(onCall.max) > 0 ? { maxMinutesPer7d: Math.round(Number(onCall.max) * 60), restAfterMinutes: Math.round(Number(onCall.rest) * 60) } : undefined,
  }, { onSuccess: () => toast.success(t("pro.saved")), onError: () => toast.error(t("pro.cal.failed")) });
  return (
    <Section title={t("pro.rules.title")} testId="pro-rules">
      <p className="text-sm text-muted-foreground">{t("pro.rules.hoursHint")}</p>
      <ul className="space-y-2">
        {days.map((r, d) => (
          <li key={d} className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex w-32 items-center gap-2"><input type="checkbox" checked={r.on} onChange={(e) => setDay(d, { on: e.target.checked })} />{dayName(d)}</label>
            <Input className="w-32" type="time" aria-label={`${dayName(d)} ${t("pro.cal.from")}`} disabled={!r.on} value={r.from} onChange={(e) => setDay(d, { from: e.target.value })} />
            <Input className="w-32" type="time" aria-label={`${dayName(d)} ${t("pro.cal.to")}`} disabled={!r.on} value={r.to} onChange={(e) => setDay(d, { to: e.target.value })} />
          </li>
        ))}
      </ul>
      <h3 className="text-sm font-semibold">{t("pro.rules.resources")}</h3>
      {resources.map((r, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2">
          <FormField label={t("pro.rules.resource")}><Input dir="ltr" value={r.resourceKey} onChange={(e) => setResources(resources.map((x, j) => (j === i ? { ...x, resourceKey: e.target.value } : x)))} /></FormField>
          <FormField label={t("pro.rules.capacity")}><Input className="w-24" type="number" min={1} value={r.capacity} onChange={(e) => setResources(resources.map((x, j) => (j === i ? { ...x, capacity: e.target.value } : x)))} /></FormField>
          <Button size="sm" variant="ghost" onClick={() => setResources(resources.filter((_, j) => j !== i))}>{t("pro.cal.remove")}</Button>
        </div>
      ))}
      <Button size="sm" variant="outline" onClick={() => setResources([...resources, { resourceKey: "", capacity: "1" }])}>{t("pro.rules.add")}</Button>
      <h3 className="text-sm font-semibold">{t("pro.rules.onCall")}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={t("pro.rules.maxHours")}><Input type="number" min={0} max={168} value={onCall.max} onChange={(e) => setOnCall({ ...onCall, max: e.target.value })} /></FormField>
        <FormField label={t("pro.rules.rest")}><Input type="number" min={0} max={48} value={onCall.rest} onChange={(e) => setOnCall({ ...onCall, rest: e.target.value })} /></FormField>
      </div>
      <Button onClick={save} disabled={saveRules.isPending} data-testid="pro-rules-save">{t("pro.save")}</Button>
    </Section>
  );
}

export function SchedulingRules({ orgRef }: { orgRef: string }) {
  const q = useFacilityRules(orgRef);
  return q.data ? <Form key={JSON.stringify(q.data)} orgRef={orgRef} initial={q.data} /> : null;
}
