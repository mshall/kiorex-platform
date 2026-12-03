import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Building2, Link2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { useCandidates, useFacilityLinks, useFacilityRecords, useLinkFacility, useRadiologyRegistrations, useRecordLicenceEvidence, type CandidateFacility, type LicenceEvidence } from "@/api/imagingLinks";
import { Input } from "@/components/ui/input";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { PageHeader, StatusChip } from "@/components/kit";
import { formatDateTime } from "@/lib/format";

const selectCls = "h-11 w-full max-w-md rounded-xl border border-input bg-card px-3 text-sm";

/**
 * G-XP-01 (2c-A): ops links each imaging facility to the Kiorly Radiology partner registration that runs it, once, at partner onboarding. The candidate list comes from the
 * centre itself (service token). A re-link moves where bookings, referral updates and report reads go, so it asks for a reason; the API audits both and lets only super admin write.
 */
export default function ImagingLinksPage() {
  const { t, i18n } = useTranslation(); const { user } = useAuth();
  const isSuper = !!user?.roles.includes("super_admin");
  const regs = useRadiologyRegistrations(); const links = useFacilityLinks();
  const [regId, setRegId] = useState<string | null>(null);
  const cands = useCandidates(regId);
  const link = useLinkFacility();
  const [relink, setRelink] = useState<CandidateFacility | null>(null); const [note, setNote] = useState("");
  const errText = (e: unknown) => { const code = e instanceof ApiError ? e.code : ""; const k = `imgLink.err.${code}`; return code && t(k) !== k ? t(k) : t("imgLink.err.generic"); };
  const save = (f: CandidateFacility, re?: string) => link.mutate({ facilityId: f.facilityId, registrationId: regId!, radiologyOrgId: f.orgId, ...(re ? { relink: true, note: re } : {}) }, {
    onSuccess: (r) => { toast.success(r.unchanged ? t("imgLink.unchangedToast") : t("imgLink.done")); setRelink(null); setNote(""); },
    onError: (e) => toast.error(errText(e)),
  });
  const byFacility = new Map((links.data ?? []).map((l) => [l.facilityId, l]));
  const records = useFacilityRecords(); const recOf = new Map((records.data ?? []).map((r) => [r.facilityId, r]));
  const evidence = useRecordLicenceEvidence();
  const blank: LicenceEvidence = { licenceNo: "", issuer: "", licenceValidUntil: "", radiationLicenceNo: "", radiationLicenceValidUntil: "", documentRef: "", note: "" };
  const [ev, setEv] = useState<{ facilityId: string; name: string } | null>(null); const [form, setForm] = useState<LicenceEvidence>(blank);
  const evErr = (e: unknown) => { const code = e instanceof ApiError ? e.code : ""; const k = `imgLink.lic.err.${code}`; return code && t(k) !== k ? t(k) : t("imgLink.lic.err.generic"); };
  const saveEvidence = () => ev && evidence.mutate({ facilityId: ev.facilityId, ...Object.fromEntries(Object.entries(form).filter(([, v]) => v !== "")) as LicenceEvidence }, {
    onSuccess: () => { toast.success(t("imgLink.lic.saved")); setEv(null); setForm(blank); }, onError: (e) => toast.error(evErr(e)),
  });
  return (
    <div data-testid="imaging-links-page">
      <PageHeader title={t("imgLink.title")} hint={t("imgLink.hint")} icon={<Building2 />} />
      <p className="mb-4 rounded-lg border bg-muted/40 p-3 text-sm" data-testid="img-link-flag">{t("imgLink.flagNote")}</p>
      {!isSuper && <p className="mb-4 flex items-start gap-2 text-sm text-muted-foreground" data-testid="img-link-readonly"><Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{t("imgLink.onlySuper")}</p>}

      <section className="mb-8">
        {regs.isLoading ? <CardSkeleton rows={1} /> : regs.error ? <ErrorState error={regs.error} onRetry={() => void regs.refetch()} /> : !regs.data?.length ? <EmptyState title={t("imgLink.noRegistrations")} /> : (
          <Label className="flex flex-col gap-2">{t("imgLink.registration")}
            <select className={selectCls} value={regId ?? ""} onChange={(e) => setRegId(e.target.value || null)} data-testid="img-link-registration">
              <option value="">{t("imgLink.pick")}</option>
              {regs.data.map((r) => <option key={r.id} value={r.id} disabled={!r.active}>{r.name}{r.active ? "" : ` (${t("imgLink.inactive")})`}</option>)}
            </select>
          </Label>)}
        {regId && (
          <div className="mt-4">
            <h2 className="mb-2 text-sm font-semibold">{t("imgLink.candidates")}</h2>
            {cands.isLoading ? <CardSkeleton rows={2} /> : cands.error ? <p className="text-sm text-destructive" role="alert" data-testid="img-link-cand-error">{t("imgLink.candidatesError")}</p> : !cands.data?.length ? <EmptyState title={t("imgLink.noCandidates")} /> : (
              <ul className="divide-y rounded-xl border">{cands.data.map((f) => {
                const cur = byFacility.get(f.facilityId);
                const same = cur && cur.registrationId === regId && cur.radiologyOrgId === f.orgId;
                return (
                  <li key={f.facilityId} className="flex flex-wrap items-center justify-between gap-3 p-3" data-testid="img-link-cand" data-facility={f.facilityId}>
                    <div><bdi className="font-medium">{f.name}</bdi><div className="text-xs text-muted-foreground" dir="ltr">{f.facilityId} · {f.orgId}{f.modalities?.length ? ` · ${f.modalities.join(", ")}` : ""}</div></div>
                    {same ? <StatusChip tone="success">{t("imgLink.linked")}</StatusChip>
                      : cur ? <div className="flex items-center gap-2"><StatusChip tone="warning">{t("imgLink.linkedOther")}</StatusChip>{isSuper && <Button size="sm" variant="outline" onClick={() => { setNote(""); setRelink(f); }}>{t("imgLink.relink")}</Button>}</div>
                      : isSuper && <Button size="sm" onClick={() => save(f)} disabled={link.isPending}><Link2 className="me-1 h-4 w-4" aria-hidden="true" />{t("imgLink.link")}</Button>}
                  </li>);
              })}</ul>)}
          </div>)}
      </section>

      <h2 className="mb-2 text-sm font-semibold">{t("imgLink.links")}</h2>
      {links.isLoading ? <CardSkeleton rows={2} /> : links.error ? <ErrorState error={links.error} onRetry={() => void links.refetch()} /> : !links.data?.length ? <EmptyState title={t("imgLink.none")} /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[44rem] text-sm"><thead><tr className="border-b text-xs text-muted-foreground">{["facility", "org", "registration", "licence", "by", "note", "updated"].map((k) => <th key={k} scope="col" className="py-2 pe-3 text-start font-medium">{t(`imgLink.col.${k}`)}</th>)}</tr></thead>
          <tbody>{links.data.map((l) => (
            <tr key={l.facilityId} className="border-b" data-testid="img-link-row">
              <th scope="row" className="py-2 pe-3 text-start font-medium"><bdi>{l.facilityName ?? l.facilityId}</bdi><div className="text-xs font-normal text-muted-foreground" dir="ltr">{l.facilityId}</div></th>
              <td className="py-2 pe-3" dir="ltr">{l.radiologyOrgId}</td>
              <td className="py-2 pe-3"><bdi>{l.registrationName ?? l.registrationId}</bdi>{!l.registrationActive && <> <StatusChip tone="danger">{t("imgLink.inactive")}</StatusChip></>}</td>
              <td className="py-2 pe-3" data-testid="img-link-licence">{(() => { const r = recOf.get(l.facilityId); return (
                <div className="flex flex-col items-start gap-1">
                  {r?.licenceNo ? <span><bdi dir="ltr">{r.licenceNo}</bdi>{r.licenceValidUntil && <span className="text-xs text-muted-foreground"> · {t("imgLink.lic.until", { date: formatDateTime(r.licenceValidUntil, i18n.language) })}</span>}{r.licenceSource && <> <StatusChip tone={r.licenceSource === "OPS_ENTRY" ? "info" : "success"}>{t(`imgLink.lic.${r.licenceSource}`)}</StatusChip></>}</span> : <span className="text-muted-foreground">{t("imgLink.lic.none")}</span>}
                  {r && isSuper && <Button size="sm" variant="outline" onClick={() => { setForm(blank); setEv({ facilityId: l.facilityId, name: l.facilityName ?? l.facilityId }); }} data-testid="img-link-evidence">{t("imgLink.lic.record")}</Button>}
                </div>); })()}</td>
              <td className="py-2 pe-3" dir="ltr">{l.linkedBy}</td>
              <td className="py-2 pe-3"><bdi>{l.note ?? "-"}</bdi></td>
              <td className="py-2 pe-3">{formatDateTime(l.updatedAt, i18n.language)}</td>
            </tr>))}</tbody></table></div>)}

      <Dialog open={!!ev} onOpenChange={(o) => !o && setEv(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("imgLink.lic.title", { facility: ev?.name ?? "" })}</DialogTitle><DialogDescription>{t("imgLink.lic.body")}</DialogDescription></DialogHeader>
          <div className="grid gap-3">
            {(["licenceNo", "issuer", "licenceValidUntil", "radiationLicenceNo", "radiationLicenceValidUntil", "documentRef", "note"] as const).map((k) => (
              <Label key={k} className="flex flex-col gap-1">{t(`imgLink.lic.${k}`)}
                <Input type={k.endsWith("ValidUntil") ? "date" : "text"} maxLength={300} value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} data-testid={`img-lic-${k}`} />
              </Label>))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEv(null)}>{t("imgLink.cancel")}</Button>
            <Button onClick={saveEvidence} disabled={!form.licenceNo || form.issuer.trim().length < 2 || !form.licenceValidUntil || form.documentRef.trim().length < 3 || evidence.isPending} data-testid="img-lic-save">{t("imgLink.lic.save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!relink} onOpenChange={(o) => !o && setRelink(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("imgLink.relinkTitle", { facility: relink?.name ?? "" })}</DialogTitle><DialogDescription>{t("imgLink.relinkBody")}</DialogDescription></DialogHeader>
          <Label className="flex flex-col gap-2">{t("imgLink.noteLabel")}<Textarea value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} data-testid="img-link-note" /></Label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRelink(null)}>{t("imgLink.cancel")}</Button>
            <Button onClick={() => relink && save(relink, note.trim())} disabled={note.trim().length < 3 || link.isPending} data-testid="img-link-confirm">{t("imgLink.confirm")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
