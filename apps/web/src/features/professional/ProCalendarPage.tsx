import { useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { useExternalCalendars, useProActions, useProCalendar, type CalendarData, type WorkingHour } from "@/api/professional";
import { ApiError } from "@/api/errors";
import { FormField, PageHeader, StatusBanner, StatusChip } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime, formatDayLong, formatTime } from "@/lib/format";
import { Gate, Loaded, Nothing, ProNav, Section } from "./shared";

const TONE = { AVAILABLE: "success", BUSY: "danger", TENTATIVELY_HELD: "warning", UNKNOWN: "neutral", UNAVAILABLE: "neutral" } as const;
/** Working hours are entered as the market's wall clock; the server applies the zone rules of each date. */
const ZONE = "Africa/Cairo";
const toMinutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function Blocks({ data }: { data: CalendarData }) {
  const { t, i18n } = useTranslation();
  const { addBlock, removeBlock } = useProActions();
  const [form, setForm] = useState({ from: "", to: "", title: "" });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    addBlock.mutate({ startsAt: new Date(form.from).toISOString(), endsAt: new Date(form.to).toISOString(), title: form.title || undefined }, {
      onSuccess: () => setForm({ from: "", to: "", title: "" }),
      onError: (err) => toast.error(err instanceof ApiError && err.code === "PRACTITIONER_NOT_AVAILABLE" ? t("pro.cal.taken") : t("pro.cal.failed")),
    });
  };
  return (
    <>
      <Section title={t("pro.cal.commitments")} testId="pro-commitments">
        {data.entries.length === 0 ? <Nothing /> : (
          <ul className="divide-y divide-border text-sm">
            {data.entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><span className="font-medium">{e.privateTitle || t(`pro.category.${e.category}`, e.category)}</span><span className="block text-muted-foreground">{formatDateTime(e.startsAt, i18n.language)} – {formatTime(e.endsAt, i18n.language)}</span></span>
                <span className="flex items-center gap-2">
                  {e.state === "HELD" && <StatusChip tone="warning">{t("pro.cal.status.TENTATIVELY_HELD")}</StatusChip>}
                  {e.source === "PERSONAL" && <Button size="sm" variant="ghost" onClick={() => removeBlock.mutate(e.id)} data-testid={`pro-remove-${e.id}`}>{t("pro.cal.remove")}</Button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title={t("pro.cal.block")}>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <FormField label={t("pro.cal.from")} required><Input type="datetime-local" required value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} /></FormField>
          <FormField label={t("pro.cal.to")} required><Input type="datetime-local" required value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></FormField>
          <FormField label={t("pro.cal.note")} hint={t("pro.cal.noteHint")} className="sm:col-span-2"><Input maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></FormField>
          <Button type="submit" disabled={addBlock.isPending} data-testid="pro-block-save">{t("pro.cal.blockSave")}</Button>
        </form>
      </Section>
    </>
  );
}

function Hours({ initial }: { initial: WorkingHour[] }) {
  const { t, i18n } = useTranslation();
  const { saveHours } = useProActions();
  const [rows, setRows] = useState(() => Array.from({ length: 7 }, (_, d) => {
    const h = initial.find((x) => x.weekday === d && !x.facilityId);
    return { on: !!h, from: toTime(h?.startMinute ?? 540), to: toTime(h?.endMinute ?? 1020) };
  }));
  // 7 January 2024 was a Sunday, matching weekday 0
  const dayName = (d: number) => new Intl.DateTimeFormat(i18n.language.startsWith("ar") ? "ar-EG" : "en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + d)));
  const set = (d: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((r, i) => (i === d ? { ...r, ...patch } : r)));
  const save = () => saveHours.mutate(
    [...initial.filter((h) => h.facilityId).map(({ facilityId, weekday, startMinute, endMinute, timezone }) => ({ facilityId, weekday, startMinute, endMinute, timezone })),
      ...rows.flatMap((r, weekday) => (r.on ? [{ weekday, startMinute: toMinutes(r.from), endMinute: toMinutes(r.to), timezone: ZONE }] : []))],
    { onSuccess: () => toast.success(t("pro.saved")), onError: () => toast.error(t("pro.cal.failed")) },
  );
  return (
    <Section title={t("pro.cal.hours")} testId="pro-hours">
      <p className="text-sm text-muted-foreground">{t("pro.cal.hoursHint")}</p>
      <ul className="space-y-2">
        {rows.map((r, d) => (
          <li key={d} className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex w-32 items-center gap-2"><input type="checkbox" checked={r.on} onChange={(e) => set(d, { on: e.target.checked })} />{dayName(d)}</label>
            <Input className="w-32" type="time" aria-label={`${dayName(d)} ${t("pro.cal.from")}`} disabled={!r.on} value={r.from} onChange={(e) => set(d, { from: e.target.value })} />
            <Input className="w-32" type="time" aria-label={`${dayName(d)} ${t("pro.cal.to")}`} disabled={!r.on} value={r.to} onChange={(e) => set(d, { to: e.target.value })} />
          </li>
        ))}
      </ul>
      <Button onClick={save} disabled={saveHours.isPending} data-testid="pro-hours-save">{t("pro.save")}</Button>
    </Section>
  );
}

/** Test connections only: no real calendar provider is wired. Only busy time would be imported, never titles. */
function External() {
  const { t, i18n } = useTranslation();
  const { connectCalendar, syncCalendar, disconnectCalendar } = useProActions();
  const [label, setLabel] = useState("");
  const rows = useExternalCalendars().data?.calendars ?? [];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    connectCalendar.mutate(label, { onSuccess: () => setLabel(""), onError: () => toast.error(t("pro.cal.failed")) });
  };
  return (
    <Section title={t("pro.cal.external")} testId="pro-external">
      <p className="text-sm text-muted-foreground">{t("pro.cal.externalHint")}</p>
      <ul className="divide-y divide-border text-sm">
        {rows.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><span className="font-medium">{c.label}</span><span className="block text-muted-foreground">{c.lastSyncAt ? formatDateTime(c.lastSyncAt, i18n.language) : "—"}</span></span>
            <span className="flex items-center gap-2">
              <StatusChip tone={c.status === "CONNECTED" ? "success" : "danger"}>{t(`pro.cal.connection.${c.status}`, c.status)}</StatusChip>
              <Button size="sm" variant="outline" onClick={() => syncCalendar.mutate(c.id)}>{t("pro.cal.sync")}</Button>
              <Button size="sm" variant="ghost" onClick={() => disconnectCalendar.mutate(c.id)}>{t("pro.cal.remove")}</Button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <FormField label={t("pro.cal.externalName")} required><Input required maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} /></FormField>
        <Button type="submit" disabled={connectCalendar.isPending} data-testid="pro-external-connect">{t("pro.cal.connect")}</Button>
      </form>
    </Section>
  );
}

function Body() {
  const { t, i18n } = useTranslation();
  const [week, setWeek] = useState(0);
  const range = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() + week * 7);
    return { from: start.toISOString(), to: new Date(start.getTime() + 7 * 86_400_000).toISOString() };
  }, [week]);
  const q = useProCalendar(range.from, range.to);
  return (
    <Loaded q={q}>
      {(data) => (
        <div className="space-y-4">
          {data.conflicts.length > 0 && (
            <StatusBanner tone="danger" title={t("pro.cal.conflicts")} data-testid="pro-conflicts">
              <ul>{data.conflicts.map((c) => <li key={`${c.a.id}-${c.b.id}`}>{formatDateTime(c.a.startsAt, i18n.language)}</li>)}</ul>
            </StatusBanner>
          )}
          <Section title={t("pro.cal.week", { date: formatDayLong(range.from, i18n.language) })} testId="pro-freebusy">
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setWeek(week - 1)}>{t("pro.cal.previous")}</Button>
              <Button size="sm" variant="outline" onClick={() => setWeek(week + 1)}>{t("pro.cal.next")}</Button>
            </div>
            <ul className="space-y-1.5 text-sm">
              {data.availability.filter((s) => s.status !== "UNAVAILABLE").map((s) => (
                <li key={s.from} className="flex items-center justify-between gap-3"><span>{formatDateTime(s.from, i18n.language)} – {formatDateTime(s.to, i18n.language)}</span><StatusChip tone={TONE[s.status]}>{t(`pro.cal.status.${s.status}`)}</StatusChip></li>
              ))}
            </ul>
          </Section>
          <Blocks data={data} />
          <External />
          <Hours key={JSON.stringify(data.hours)} initial={data.hours} />
        </div>
      )}
    </Loaded>
  );
}

export default function ProCalendarPage() {
  const { t } = useTranslation();
  return (
    <Gate>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.nav.calendar")} hint={t("pro.cal.hint")} icon={<CalendarClock />} />
        <ProNav />
        <Body />
      </div>
    </Gate>
  );
}
