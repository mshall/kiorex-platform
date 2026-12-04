import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Award, CalendarClock, Lock, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { DataTable } from "@/components/DataTable";
import { CardSkeleton, ErrorState } from "@/components/states";
import { PageHeader, StatusChip, type Tone } from "@/components/kit";
import { ApiError } from "@/api/errors";
import {
  fill, useDecideAppeal, useDecideConduct, useRelAudit, useRelConduct, useRelConfig, useRelDisputes, useRelPreview, useRelSanctions, useResolveDispute, useSaveRelConfig,
  type Bi, type RelConfig, type WordingKey,
} from "@/api/reliability";
import { formatDateTime } from "@/lib/format";

const TYPES = ["CLINIC", "NURSE", "PHYSIO", "DENTAL", "RADIOLOGY", "PHARMACY", "LAB"] as const;
const WORDING: WordingKey[] = ["RELIABLE", "NEW", "NOTE_NO_SHOWS", "NOTE_LATE_CANCELS", "NOTE_OVERDUE", "VALUED"];
const IND_TONE: Record<string, Tone> = { RELIABLE: "success", NEW: "info", NOTE: "warning" };
const pick = (lang: string, b: Bi) => (lang.startsWith("ar") ? b.ar : b.en);

/** The card a provider sees in its booking view (Clinic, Nurse, Physio, Dental, Radiology), rendered from the same wording and data as POST /vertical/reliability/indicator. */
export function ProviderIndicatorCard({ indicator, label, valued, deposit, sample }: { indicator: "RELIABLE" | "NEW" | "NOTE"; label: Bi; valued: Bi | null; deposit: boolean; sample?: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <article className="rounded-2xl border bg-card p-4 shadow-sm" aria-label={t("rel.preview.title")} data-testid="provider-indicator-card" data-indicator={indicator}>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><UserRound className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">{t("rel.preview.patient")}</p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />{t("rel.preview.time")}</p>
        </div>
        {sample && <StatusChip tone="neutral" dot={false}>{t("rel.preview.sample")}</StatusChip>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusChip tone={IND_TONE[indicator]}><bdi>{pick(i18n.language, label)}</bdi></StatusChip>
        {valued && <StatusChip tone="brand"><Award className="h-3.5 w-3.5" aria-hidden="true" /><bdi>{pick(i18n.language, valued)}</bdi></StatusChip>}
        {deposit && <StatusChip tone="info" dot={false}>{t("rel.preview.deposit")}</StatusChip>}
      </div>
    </article>
  );
}

function ReasonDialog({ open, title, withDays, pending, onClose, onConfirm }: { open: boolean; title: string; withDays?: boolean; pending: boolean; onClose: () => void; onConfirm: (reason: string, days?: number) => void }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState(""); const [days, setDays] = useState(""); // the caller keys this dialog per action, so each opening starts empty
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="rel-reason-dialog">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{t("rel.dialog.reasonHint")}</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label htmlFor="rel-reason">{t("rel.dialog.reason")}</Label><Textarea id="rel-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} data-testid="rel-reason" /></div>
          {withDays && <div className="space-y-1"><Label htmlFor="rel-days">{t("rel.dialog.days")}</Label><Input id="rel-days" inputMode="numeric" dir="ltr" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} /></div>}
        </div>
        <DialogFooter className="gap-2"><Button variant="outline" onClick={onClose}>{t("rel.dialog.cancel")}</Button><Button disabled={pending || reason.trim().length < 5} onClick={() => onConfirm(reason.trim(), days ? Number(days) : undefined)} data-testid="rel-confirm">{t("rel.dialog.confirm")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const errText = (t: (k: string) => string, e: unknown) => { const c = e instanceof ApiError ? e.code : ""; const k = `rel.err.${c}`; return c && t(k) !== k ? t(k) : t("rel.err.generic"); };

function Filter({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  return <div className="mb-3 flex flex-wrap gap-2" role="radiogroup">{options.map((o) => <button key={o} type="button" role="radio" aria-checked={value === o} data-active={value === o} className="kx-chip min-h-10 px-3" onClick={() => onChange(o)}>{t(`rel.status.${o}`)}</button>)}</div>;
}

function Disputes() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState("OPEN");
  const q = useRelDisputes(status); const m = useResolveDispute();
  const [act, setAct] = useState<{ id: string; decision: "UPHOLD" | "REJECT" } | null>(null);
  return (<>
    <Filter value={status} options={["OPEN", "UPHELD", "REJECTED"]} onChange={setStatus} />
    {q.isLoading ? <CardSkeleton rows={2} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
      <DataTable caption={t("rel.tabs.disputes")} rows={q.data!} rowKey={(x) => x.id} empty={t("rel.none")} columns={[
        { key: "o", header: t("rel.col.opened"), className: "whitespace-nowrap", cell: (x) => formatDateTime(x.createdAt, i18n.language) },
        { key: "p", header: t("rel.col.patient"), cell: (x) => <code className="text-xs">{x.sub}</code> },
        { key: "e", header: t("rel.col.entry"), cell: (x) => x.fact ? <span>{t(`rel.kind.${x.fact.kind}`)} · <span className="text-muted-foreground">{x.fact.providerType} · {formatDateTime(x.fact.occurredAt, i18n.language)}</span></span> : "—" },
        { key: "r", header: t("rel.col.reason"), cell: (x) => <span>{t(`rel.reasons.${x.reasonCode}`)}{x.note && <span className="block text-xs text-muted-foreground"><bdi>{x.note}</bdi></span>}</span> },
        { key: "d", header: t("rel.col.decision"), cell: (x) => x.status === "OPEN" ? <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setAct({ id: x.id, decision: "UPHOLD" })}>{t("rel.act.uphold")}</Button><Button size="sm" variant="outline" onClick={() => setAct({ id: x.id, decision: "REJECT" })}>{t("rel.act.reject")}</Button></div> : <span><StatusChip tone={x.status === "UPHELD" ? "success" : "neutral"}>{t(`rel.status.${x.status}`)}</StatusChip> <span className="text-xs">{x.resolutionReason}</span></span> },
      ]} />
    )}
    <ReasonDialog key={act ? `${act.id}:${act.decision}` : "none"} open={!!act} title={act ? t(act.decision === "UPHOLD" ? "rel.act.uphold" : "rel.act.reject") : ""} pending={m.isPending} onClose={() => setAct(null)}
      onConfirm={(reason) => act && m.mutate({ ...act, reason }, { onSuccess: () => { toast.success(t("rel.done")); setAct(null); }, onError: (e) => toast.error(errText(t, e)) })} />
  </>);
}

function Conduct() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState("OPEN");
  const q = useRelConduct(status); const m = useDecideConduct();
  const [act, setAct] = useState<{ id: string; action: "WARN" | "SUSPEND" | "DISMISS" } | null>(null);
  return (<>
    <Filter value={status} options={["OPEN", "ACTIONED", "DISMISSED"]} onChange={setStatus} />
    {q.isLoading ? <CardSkeleton rows={2} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
      <DataTable caption={t("rel.tabs.conduct")} rows={q.data!} rowKey={(x) => x.id} empty={t("rel.none")} columns={[
        { key: "o", header: t("rel.col.opened"), className: "whitespace-nowrap", cell: (x) => formatDateTime(x.createdAt, i18n.language) },
        { key: "p", header: t("rel.col.patient"), cell: (x) => <code className="text-xs">{x.sub}</code> },
        { key: "v", header: t("rel.col.provider"), cell: (x) => <code className="text-xs">{x.providerKey}</code> },
        { key: "c", header: t("rel.col.category"), cell: (x) => <span>{t(`rel.cat.${x.category}`)}{x.note && <span className="block text-xs text-muted-foreground"><bdi>{x.note}</bdi></span>}</span> },
        { key: "d", header: t("rel.col.decision"), cell: (x) => x.status === "OPEN" ? <div className="flex flex-wrap gap-2">{(["WARN", "SUSPEND", "DISMISS"] as const).map((a) => <Button key={a} size="sm" variant="outline" onClick={() => setAct({ id: x.id, action: a })}>{t(`rel.act.${a === "WARN" ? "warn" : a === "SUSPEND" ? "suspend" : "dismiss"}`)}</Button>)}</div> : <span><StatusChip tone="neutral">{x.outcome}</StatusChip> <span className="text-xs">{x.reason}</span></span> },
      ]} />
    )}
    <ReasonDialog key={act ? `${act.id}:${act.action}` : "none"} open={!!act} withDays={act?.action === "SUSPEND"} title={act ? t(`rel.act.${act.action === "WARN" ? "warn" : act.action === "SUSPEND" ? "suspend" : "dismiss"}`) : ""} pending={m.isPending} onClose={() => setAct(null)}
      onConfirm={(reason, days) => act && m.mutate({ ...act, reason, days }, { onSuccess: () => { toast.success(t("rel.done")); setAct(null); }, onError: (e) => toast.error(errText(t, e)) })} />
  </>);
}

function Appeals() {
  const { t, i18n } = useTranslation();
  const q = useRelSanctions("APPEALED"); const m = useDecideAppeal();
  const [act, setAct] = useState<{ id: string; decision: "LIFT" | "UPHOLD" } | null>(null);
  return (<>
    {q.isLoading ? <CardSkeleton rows={2} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
      <DataTable caption={t("rel.tabs.appeals")} rows={q.data!} rowKey={(x) => x.id} empty={t("rel.none")} columns={[
        { key: "o", header: t("rel.col.opened"), className: "whitespace-nowrap", cell: (x) => formatDateTime(x.appealedAt ?? x.createdAt, i18n.language) },
        { key: "p", header: t("rel.col.patient"), cell: (x) => <code className="text-xs">{x.sub}</code> },
        { key: "s", header: t("rel.col.sanction"), cell: (x) => <span>{x.kind}<span className="block text-xs text-muted-foreground"><bdi>{x.reason}</bdi></span></span> },
        { key: "a", header: t("rel.col.appeal"), cell: (x) => <bdi className="text-sm">{x.appealNote}</bdi> },
        { key: "d", header: t("rel.col.decision"), cell: (x) => <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setAct({ id: x.id, decision: "LIFT" })}>{t("rel.act.lift")}</Button><Button size="sm" variant="outline" onClick={() => setAct({ id: x.id, decision: "UPHOLD" })}>{t("rel.act.keep")}</Button></div> },
      ]} />
    )}
    <ReasonDialog key={act ? `${act.id}:${act.decision}` : "none"} open={!!act} title={act ? t(act.decision === "LIFT" ? "rel.act.lift" : "rel.act.keep") : ""} pending={m.isPending} onClose={() => setAct(null)}
      onConfirm={(reason) => act && m.mutate({ ...act, reason }, { onSuccess: () => { toast.success(t("rel.done")); setAct(null); }, onError: (e) => toast.error(errText(t, e)) })} />
  </>);
}

function Num({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (n: number) => void }) {
  return <div className="space-y-1"><Label htmlFor={id}>{label}</Label><Input id={id} inputMode="numeric" dir="ltr" value={String(value)} onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "") || 0))} /></div>;
}
function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="kx-card space-y-3 p-5"><h2 className="text-base font-semibold">{title}</h2>{children}</section>;
}

function Settings() {
  const { t, i18n } = useTranslation();
  const q = useRelConfig(); const save = useSaveRelConfig();
  const [draft, setC] = useState<RelConfig | null>(null); const [reason, setReason] = useState(""); const [sub, setSub] = useState(""); const [look, setLook] = useState("");
  const pv = useRelPreview(look);
  const c = draft ?? q.data ?? null; // edits live in the draft until saved; the saved version comes back from the server
  if (q.isLoading || !c) return q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : <CardSkeleton rows={3} />;
  const set = <K extends keyof RelConfig>(k: K, v: RelConfig[K]) => setC({ ...c, [k]: v });
  const note = { en: fill(c.wording.NOTE_NO_SHOWS.en, { n: 2, total: 6 }), ar: fill(c.wording.NOTE_NO_SHOWS.ar, { n: 2, total: 6 }) };
  const submit = () => save.mutate({ windowBookings: c.windowBookings, windowMonths: c.windowMonths, newPatientMinBookings: c.newPatientMinBookings, lateCancelHours: c.lateCancelHours, depositNoShowThreshold: c.depositNoShowThreshold, depositAmountMinor: c.depositAmountMinor, badgeMinAttended: c.badgeMinAttended, shareAcrossProviders: c.shareAcrossProviders, wording: c.wording, reason: reason.trim() },
    { onSuccess: () => { toast.success(t("rel.done")); setReason(""); setC(null); }, onError: (e) => toast.error(errText(t, e)) });
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-4">
        <Card title={t("rel.settings.windows")}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Num id="wb" label={t("rel.settings.windowBookings")} value={c.windowBookings} onChange={(n) => set("windowBookings", n)} />
            <Num id="wm" label={t("rel.settings.windowMonths")} value={c.windowMonths} onChange={(n) => set("windowMonths", n)} />
            <Num id="nm" label={t("rel.settings.newMin")} value={c.newPatientMinBookings} onChange={(n) => set("newPatientMinBookings", n)} />
          </div>
          <div className="flex items-center gap-3 rounded-xl border p-3"><Label htmlFor="share" className="min-w-0 flex-1">{t("rel.settings.share")}</Label><Switch id="share" checked={c.shareAcrossProviders} onCheckedChange={(v) => set("shareAcrossProviders", v)} /></div>
        </Card>
        <Card title={t("rel.settings.lateCancel")}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{TYPES.map((ty) => <Num key={ty} id={`lc-${ty}`} label={ty} value={c.lateCancelHours[ty] ?? 24} onChange={(n) => set("lateCancelHours", { ...c.lateCancelHours, [ty]: n })} />)}</div>
        </Card>
        <Card title={t("rel.settings.deposit")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Num id="dt" label={t("rel.settings.depositThreshold")} value={c.depositNoShowThreshold} onChange={(n) => set("depositNoShowThreshold", n)} />
            <Num id="da" label={t("rel.settings.depositAmount")} value={c.depositAmountMinor} onChange={(n) => set("depositAmountMinor", n)} />
          </div>
        </Card>
        <Card title={t("rel.settings.badge")}><Num id="bm" label={t("rel.settings.badgeMin")} value={c.badgeMinAttended} onChange={(n) => set("badgeMinAttended", n)} /></Card>
        <Card title={t("rel.settings.wording")}>
          <p className="text-xs text-muted-foreground">{t("rel.settings.placeholders")}</p>
          {WORDING.map((k) => (
            <fieldset key={k} className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-1 text-sm font-medium">{t(`rel.w.${k}`)}</legend>
              <Input aria-label={`${t(`rel.w.${k}`)} — ${t("rel.settings.en")}`} dir="ltr" value={c.wording[k].en} maxLength={120} onChange={(e) => set("wording", { ...c.wording, [k]: { ...c.wording[k], en: e.target.value } })} />
              <Input aria-label={`${t(`rel.w.${k}`)} — ${t("rel.settings.ar")}`} dir="rtl" lang="ar" value={c.wording[k].ar} maxLength={120} onChange={(e) => set("wording", { ...c.wording, [k]: { ...c.wording[k], ar: e.target.value } })} />
            </fieldset>
          ))}
        </Card>
        <section className="kx-card flex flex-wrap items-end gap-3 p-5">
          <div className="min-w-0 flex-1 space-y-1"><Label htmlFor="rel-cfg-reason">{t("rel.settings.reason")}</Label><Input id="rel-cfg-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></div>
          <Button disabled={save.isPending || reason.trim().length < 5} onClick={submit} data-testid="rel-save">{t("rel.settings.save")}</Button>
          <span className="w-full text-xs text-muted-foreground">{t("rel.settings.version", { v: c.version })}{c.updatedAt ? ` · ${formatDateTime(c.updatedAt, i18n.language)} · ${c.updatedBy}` : ""}</span>
        </section>
      </div>
      <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start" aria-labelledby="rel-pv-h" data-testid="rel-provider-preview">
        <h2 id="rel-pv-h" className="text-base font-semibold">{t("rel.preview.title")}</h2>
        <p className="text-xs text-muted-foreground">{t("rel.preview.hint")}</p>
        <ProviderIndicatorCard sample indicator="RELIABLE" label={c.wording.RELIABLE} valued={c.wording.VALUED} deposit={false} />
        <ProviderIndicatorCard sample indicator="NEW" label={c.wording.NEW} valued={null} deposit={false} />
        <ProviderIndicatorCard sample indicator="NOTE" label={note} valued={null} deposit />
        <form className="kx-card space-y-2 p-4" onSubmit={(e) => { e.preventDefault(); setLook(sub.trim()); }}>
          <Label htmlFor="rel-sub">{t("rel.preview.lookup")}</Label>
          <div className="flex gap-2"><Input id="rel-sub" dir="ltr" value={sub} onChange={(e) => setSub(e.target.value)} placeholder={t("rel.preview.sub")} /><Button type="submit" variant="outline" disabled={!sub.trim()}>{t("rel.preview.go")}</Button></div>
          {pv.data && <ProviderIndicatorCard indicator={pv.data.indicator} label={pv.data.label} valued={pv.data.valuedPatient} deposit={pv.data.depositAdvised} />}
          {pv.error && <ErrorState error={pv.error} />}
        </form>
      </aside>
    </div>
  );
}

function Audit() {
  const { t, i18n } = useTranslation();
  const q = useRelAudit();
  if (q.isLoading) return <CardSkeleton rows={3} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return <DataTable caption={t("rel.tabs.audit")} rows={q.data!} rowKey={(x) => x.id} empty={t("rel.none")} columns={[
    { key: "w", header: t("rel.col.opened"), className: "whitespace-nowrap", cell: (x) => formatDateTime(x.createdAt, i18n.language) },
    { key: "a", header: "Actor", cell: (x) => <code className="text-xs">{x.actor}</code> },
    { key: "c", header: "Action", cell: (x) => <code className="text-xs">{x.action}</code> },
    { key: "r", header: "Resource", cell: (x) => <code className="text-xs">{x.resourceId}</code> },
  ]} />;
}

/** `/reliability`: the private patient reliability record (founder 4 Dec 2026: no public patient rating). Ops only. */
export default function ReliabilityPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4" data-testid="ops-reliability">
      <PageHeader title={t("rel.title")} hint={t("rel.hint")} icon={<ShieldCheck />} badge={<StatusChip tone="warning"><Lock className="h-3 w-3" aria-hidden="true" />{t("rel.lockNote")}</StatusChip>} />
      <Tabs defaultValue="disputes">
        <TabsList className="h-auto w-full flex-wrap justify-start sm:w-auto">{(["disputes", "conduct", "appeals", "settings", "audit"] as const).map((k) => <TabsTrigger key={k} value={k} className="min-h-11 px-4" data-testid={`rel-tab-${k}`}>{t(`rel.tabs.${k}`)}</TabsTrigger>)}</TabsList>
        <TabsContent value="disputes" className="mt-4"><Disputes /></TabsContent>
        <TabsContent value="conduct" className="mt-4"><Conduct /></TabsContent>
        <TabsContent value="appeals" className="mt-4"><Appeals /></TabsContent>
        <TabsContent value="settings" className="mt-4"><Settings /></TabsContent>
        <TabsContent value="audit" className="mt-4"><Audit /></TabsContent>
      </Tabs>
    </div>
  );
}
