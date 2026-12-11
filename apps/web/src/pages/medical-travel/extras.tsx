import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { MT, SC, useGet, useSend, type Named } from "@/api/medicalTravel";
import { authedBlob } from "@/api/client";
import { useVault } from "@/api/services";
import { ActionButton, ActionForm, ErrorLine, Rows, Section, nameOf, useArabic, useStatus, when } from "./shared";

const select = "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";

export function CoveragePanel({ base }: { base: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const q = useGet<{ shifts: Array<{ id: string; sub: string; startsAt: string; endsAt: string }>; members: Array<{ sub: string; name: string }>; gaps: Array<{ id: string; title: string; startsAt: string }> }>(`${base}/coverage`);
  const who = (sub: string) => q.data?.members.find((m) => m.sub === sub)?.name || sub;
  return (
    <Section title={t("mt.shifts.title")} id="mt-coverage">
      <ErrorLine error={q.error} />
      {!!q.data?.gaps.length && <div className="text-sm font-medium text-warning"><p>{t("mt.shifts.gaps")}</p><ul>{q.data.gaps.map((g) => <li key={g.id}>{when(g.startsAt, ar)} · <bdi>{t(`mt.transfer.${g.title}`, { defaultValue: g.title })}</bdi></li>)}</ul></div>}
      <ul className="text-sm">{(q.data?.shifts ?? []).map((s) => (
        <li key={s.id} className="flex flex-wrap items-center gap-2"><span><bdi>{who(s.sub)}</bdi> · {when(s.startsAt, ar)} – {when(s.endsAt, ar)}</span><ActionButton path={`${base}/shifts/${s.id}`} method="DELETE">{t("mt.remove")}</ActionButton></li>
      ))}</ul>
      <ActionForm path={`${base}/shifts`} submit={t("mt.shifts.add")} fields={[
        { name: "sub", label: t("mt.shifts.who"), type: "select", required: true, options: (q.data?.members ?? []).map((m) => [m.sub, m.name || m.sub]) },
        { name: "startsAt", label: t("mt.trips.starts"), type: "datetime", required: true },
        { name: "endsAt", label: t("mt.trips.ends"), type: "datetime", required: true },
      ]} />
    </Section>
  );
}

export function SupplierUnavailable({ base, supplierId }: { base: string; supplierId: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const [open, setOpen] = useState(false);
  const q = useGet<Array<{ id: string; startsAt: string; endsAt: string }>>(open ? `${base}/suppliers/${supplierId}/unavailable` : null);
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{t("mt.availability.show")}</Button>;
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <ul>{(q.data ?? []).map((b) => <li key={b.id} className="flex flex-wrap items-center gap-2"><span>{when(b.startsAt, ar)} – {when(b.endsAt, ar)}</span><ActionButton path={`${base}/unavailable/${b.id}`} method="DELETE">{t("mt.remove")}</ActionButton></li>)}</ul>
      <ActionForm path={`${base}/suppliers/${supplierId}/unavailable`} submit={t("mt.availability.mark")} fields={[
        { name: "startsAt", label: t("mt.trips.starts"), type: "datetime", required: true },
        { name: "endsAt", label: t("mt.trips.ends"), type: "datetime", required: true },
        { name: "reason", label: t("mt.reason") },
      ]} />
    </div>
  );
}

export function AgencyDocuments({ base, inquiryId }: { base: string; inquiryId: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const [failed, setFailed] = useState<unknown>(null);
  const q = useGet<Array<{ id: string; title: string; expiresAt: string }>>(`${base}/inquiries/${inquiryId}/documents`);
  const open = (id: string, name: string) => authedBlob(`${base}/documents/${id}/content`).then((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }).catch(setFailed);
  if (!q.data?.length) return null;
  return (
    <div className="space-y-1">
      <p className="font-medium">{t("mt.documents.shared")}</p>
      <ul>{q.data.map((d) => <li key={d.id} className="flex flex-wrap items-center gap-2"><bdi>{d.title}</bdi><span className="text-muted-foreground">{t("mt.documents.until")} {when(d.expiresAt, ar)}</span><Button size="sm" variant="outline" onClick={() => open(d.id, d.title)}>{t("mt.documents.open")}</Button></li>)}</ul>
      <ErrorLine error={failed} />
    </div>
  );
}

export function PatientDocuments({ inquiryId }: { inquiryId: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [recordId, setRecord] = useState("");
  const [consent, setConsent] = useState(false);
  const send = useSend();
  const shares = useGet<Array<{ id: string; title: string; revokedAt: string | null }>>(`${MT}/inquiries/${inquiryId}/documents`);
  const vault = useVault("UPLOAD");
  const items = ((vault.data as { items?: Array<{ id: string; title?: string | null; fileName?: string | null }> } | undefined)?.items) ?? [];
  const live = (shares.data ?? []).filter((s) => !s.revokedAt);
  return (
    <div className="space-y-2">
      <ul>{live.map((s) => <li key={s.id} className="flex flex-wrap items-center gap-2"><bdi>{s.title}</bdi><ActionButton path={`${MT}/document-shares/${s.id}`} method="DELETE">{t("mt.documents.stop")}</ActionButton></li>)}</ul>
      {!open ? <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{t("mt.documents.share")}</Button> : (
        <div className="space-y-2 rounded-xl border p-3">
          <select className={select} aria-label={t("mt.documents.choose")} value={recordId} onChange={(e) => setRecord(e.target.value)}>
            <option value="">{t("mt.documents.choose")}</option>
            {items.map((r) => <option key={r.id} value={r.id}>{r.title ?? r.fileName ?? r.id}</option>)}
          </select>
          {items.length === 0 && <p className="text-xs text-muted-foreground">{t("mt.documents.none")}</p>}
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t("mt.documents.consent")}</label>
          <Button size="sm" disabled={!recordId || !consent || send.isPending} onClick={() => send.mutate({ path: `${MT}/inquiries/${inquiryId}/documents`, body: { recordId, consent } }, { onSuccess: () => { setOpen(false); setRecord(""); setConsent(false); } })}>{t("mt.documents.share")}</Button>
          <ErrorLine error={send.error} />
        </div>
      )}
    </div>
  );
}

export function SupplierSignals({ base }: { base: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const q = useGet<{ priceIncreases: Array<{ supplierId: string; key: string; fromMinor: number; toMinor: number }>; overdueInvoices: Array<{ id: string; invoiceRef: string | null; invoiceDueAt: string }> }>(`${base}/supplier-signals`);
  if (!q.data || (!q.data.priceIncreases.length && !q.data.overdueInvoices.length)) return null;
  return (
    <Section title={t("mt.signals.title")}>
      <ul className="text-sm">
        {q.data.priceIncreases.map((p) => <li key={`${p.supplierId}-${p.key}`}>{t("mt.signals.price")}: <bdi>{p.key}</bdi> <bdi dir="ltr">{p.fromMinor / 100} → {p.toMinor / 100}</bdi></li>)}
        {q.data.overdueInvoices.map((i) => <li key={i.id}>{t("mt.signals.overdue")}: <bdi>{i.invoiceRef}</bdi> · {when(i.invoiceDueAt, ar)}</li>)}
      </ul>
    </Section>
  );
}

const SCOPES = ["leads:write", "trips:read", "packages:read"];

export function SettingsTab({ base }: { base: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const portal = useGet<{ slug?: string; published?: boolean; headlineEn?: string; headlineAr?: string; aboutEn?: string; aboutAr?: string; accent?: string }>(`${base}/portal`);
  const keys = useGet<Array<{ id: string; name: string; prefix: string; scopes: string[]; expiresAt: string; revokedAt: string | null }>>(`${base}/api-keys`);
  const send = useSend();
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>([]);
  const [shown, setShown] = useState("");
  const slug = portal.data?.slug;
  return (
    <div className="space-y-4">
      <Section title={t("mt.portal.title")} id="mt-portal-settings">
        {slug && <p className="text-sm"><bdi dir="ltr">/medical-travel/p/{slug}</bdi> · {status(portal.data?.published ? "PUBLISHED" : "DRAFT")}</p>}
        <ActionForm path={`${base}/portal`} method="PUT" submit={t("mt.save")} fields={[
          { name: "slug", label: t("mt.portal.slug"), required: true },
          { name: "headlineAr", label: t("mt.portal.headlineAr") },
          { name: "headlineEn", label: t("mt.portal.headlineEn") },
          { name: "aboutAr", label: t("mt.portal.aboutAr") },
          { name: "aboutEn", label: t("mt.portal.aboutEn") },
          { name: "accent", label: t("mt.portal.accent") },
          { name: "published", label: t("mt.publish"), type: "checkbox" },
        ]} />
      </Section>
      <Section title={t("mt.keys.title")}>
        <p className="text-xs text-muted-foreground">{t("mt.keys.note")}</p>
        <Rows query={keys} empty={t("mt.empty")} render={(k) => (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p><bdi className="font-medium">{k.name}</bdi> · <bdi dir="ltr">{k.prefix}… {k.scopes.join(" ")}</bdi> · {k.revokedAt ? status("REVOKED") : when(k.expiresAt, ar)}</p>
            {!k.revokedAt && <ActionButton path={`${base}/api-keys/${k.id}`} method="DELETE">{t("mt.keys.revoke")}</ActionButton>}
          </div>
        )} />
        <input className={select} aria-label={t("mt.name")} placeholder={t("mt.name")} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="flex flex-wrap gap-4 text-sm">{SCOPES.map((s) => <label key={s} className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" checked={scopes.includes(s)} onChange={() => setScopes((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]))} />{t(`mt.keys.scope.${s.replace(":", "_")}`)}</label>)}</div>
        <Button disabled={name.trim().length < 2 || !scopes.length || send.isPending} onClick={() => send.mutate({ path: `${base}/api-keys`, body: { name, scopes } }, { onSuccess: (r) => { setShown(String(r.key)); setName(""); setScopes([]); } })}>{t("mt.keys.create")}</Button>
        <ErrorLine error={send.error} />
        {shown && <div className="rounded-xl border p-3 text-sm" role="status"><p className="font-medium">{t("mt.keys.once")}</p><code dir="ltr" className="block break-all">{shown}</code></div>}
      </Section>
    </div>
  );
}

/** The hospital's surgeon links: confirm or reject a request. The registry refuses a self-approval whatever the screen shows. */
export function Affiliations({ facilityId }: { facilityId: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const q = useGet<Array<{ id: string; status: string; practitioner: Named | null }>>(`${SC}/facilities/${encodeURIComponent(facilityId)}/affiliations`);
  const decide = (id: string) => `/api/v1/surgical-care/partners/hospital/${encodeURIComponent(facilityId)}/affiliations/${id}/decision`;
  return (
    <Section title={t("mt.facility.surgeons")}>
      <Rows query={q} empty={t("mt.empty")} render={(a) => (
        <>
          <p><bdi className="font-medium">{nameOf(a.practitioner, ar)}</bdi> · {status(a.status)}</p>
          {a.status === "REQUESTED" && <div className="flex gap-2"><ActionButton path={decide(a.id)} body={{ decision: "ACTIVE" }}>{t("mt.accept")}</ActionButton><ActionButton path={decide(a.id)} body={{ decision: "REJECTED" }}>{t("mt.reject")}</ActionButton></div>}
        </>
      )} />
    </Section>
  );
}
