import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Download, Pill, QrCode, Share2 } from "lucide-react";
import { useVaultItem, type VaultItem } from "@/api/services";
import { useRequestRefill, useRxWalletExtras } from "@/api/rxWallet";
import { QrImage } from "@/components/QrImage";
import { RxPharmacyChoice } from "@/components/RxPharmacyChoice";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/format";
import {
  canUse, groupBySource, HISTORY_SOURCES, refillState, statusTone, toAvailabilityView, walletStatus,
  type MedicationHistoryEntry, type ScheduleEntry, type Tone, type WalletStatus,
} from "@/lib/rxWallet";

const TONE: Record<Tone, string> = {
  good: "border-emerald-600/50 bg-emerald-500/10 text-foreground",
  attention: "border-amber-600/50 bg-amber-500/10 text-foreground",
  bad: "border-red-600/50 bg-red-500/10 text-foreground",
  neutral: "border-border bg-muted text-foreground",
};

/** Colour is never the only signal: every status has its own words and a hint. */
export function RxStatusBadge({ status, tone }: { status: WalletStatus; tone: Tone }) {
  const { t } = useTranslation();
  return (
    <div className={`rounded-lg border px-3 py-2 text-sm ${TONE[tone]}`} data-testid="rxw-status" data-status={status} data-tone={tone}>
      <p className="font-semibold">{t(`rxw.status.${status}`)}</p>
      <p className="text-muted-foreground">{t(`rxw.statusHint.${status}`)}</p>
    </div>
  );
}

export function MedicationHistory({ entries }: { entries: MedicationHistoryEntry[] }) {
  const { t } = useTranslation();
  const { bySource, unclassified } = groupBySource(entries);
  return (
    <section aria-labelledby="rxw-hist-h" className="space-y-2" data-testid="rxw-history">
      <h4 id="rxw-hist-h" className="text-sm font-semibold">{t("rxw.hist.title")}</h4>
      <p className="text-xs text-muted-foreground">{t("rxw.hist.note")}</p>
      {HISTORY_SOURCES.map((s) => (
        <div key={s} data-source={s} className="rounded-lg border p-2">
          <h5 className="text-sm font-medium">{t(`rxw.hist.${s}`)}</h5>
          <p className="text-xs text-muted-foreground">{t(`rxw.hist.${s}_hint`)}</p>
          {bySource[s].length === 0 ? <p className="text-sm text-muted-foreground">{t("rxw.hist.empty")}</p> : (
            <ul className="mt-1 space-y-1">{bySource[s].map((e) => <li key={e.id} className="text-sm"><bdi className="font-medium">{e.name}</bdi>{e.detail ? <span className="text-muted-foreground"> · {e.detail}</span> : null}{e.at ? <span className="text-muted-foreground"> · {formatDate(e.at, "en")}</span> : null}</li>)}</ul>
          )}
        </div>
      ))}
      {unclassified.length ? (
        <div data-source="UNCLASSIFIED" className="rounded-lg border border-dashed p-2">
          <h5 className="text-sm font-medium">{t("rxw.hist.unclassified")}</h5>
          <ul className="mt-1 space-y-1">{unclassified.map((e) => <li key={e.id} className="text-sm"><bdi>{e.name}</bdi></li>)}</ul>
        </div>
      ) : null}
    </section>
  );
}

export function MedicationSchedule({ entries }: { entries: ScheduleEntry[] | null | undefined }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="rxw-sch-h" className="space-y-2" data-testid="rxw-schedule">
      <h4 id="rxw-sch-h" className="text-sm font-semibold">{t("rxw.schedule.title")}</h4>
      <p className="text-xs text-muted-foreground">{t("rxw.schedule.note")}</p>
      {!entries || entries.length === 0 ? <p className="text-sm text-muted-foreground">{t("rxw.schedule.empty")}</p> : (
        <ul className="space-y-1">{entries.map((e) => <li key={e.id} className="rounded-lg bg-muted px-3 py-2 text-sm"><bdi className="font-medium">{e.medication}</bdi> · {e.instruction}{e.times.length ? <span className="text-muted-foreground" dir="ltr"> · {e.times.join(", ")}</span> : null}</li>)}</ul>
      )}
    </section>
  );
}

function Panel({ title, children, id }: { title: string; children: ReactNode; id: string }) {
  return <section aria-labelledby={id} className="space-y-2 border-t pt-3"><h4 id={id} className="text-sm font-semibold">{title}</h4>{children}</section>;
}

/** The wallet card (KXM UX-02). Everything beyond the vault's own data comes from the optional wallet endpoint; without it the card says what it knows and nothing more. */
export function PrescriptionCardV2({ item }: { item: VaultItem }) {
  const { t, i18n } = useTranslation();
  const uid = useId();
  const d = useVaultItem(item.id);
  const x = useRxWalletExtras(item.id);
  const refill = useRequestRefill(item.id);
  const [open, setOpen] = useState<null | "qr" | "share" | "pharmacy" | "schedule" | "history" | "view">(null);
  const [dlMsg, setDlMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const extras = x.data ?? null;
  const rx = (d.data?.prescription ?? {}) as { items?: { name?: string; drug?: string; dose?: string; dosage?: string; frequency?: string; duration?: string; strength?: string }[] | null; pdf?: { url?: string } };
  const rxState = extras?.rxState ?? (item as { rxState?: string }).rxState ?? (item.signedAt ? "ACTIVE" : null);
  const status = walletStatus({ rxState, verdicts: extras?.verdicts, requiresAuthorisation: extras?.requiresAuthorisation, expiresAt: extras?.expiresAt });
  const tone = statusTone(status, extras?.verdicts);
  const usable = canUse(status);
  const verification = d.data?.verification;
  const title = item.title ?? t("records.kind.PRESCRIPTION");
  const rs = refillState({ status, refillAllowed: extras?.refill?.allowed, refillsRemaining: extras?.refill?.remaining });

  const download = () => {
    const url = rx.pdf?.url;
    if (!url) { setDlMsg(t("rxw.download.unavailable")); return; }
    setDlMsg(null);
    window.open(url, "_blank", "noopener,noreferrer");
  };
  const copy = async () => { try { await navigator.clipboard.writeText(verification!.verifyUrl); setCopied(true); } catch { setCopied(false); } };

  return (
    <article className="kx-card space-y-4 p-5" data-testid="rxw-card" data-status={status} aria-labelledby={`${uid}-t`}>
      <div className="flex items-center gap-2"><Pill className="h-5 w-5 text-ocean" aria-hidden="true" />
        <h3 id={`${uid}-t`} className="text-lg"><Link className="hover:underline" to={`/records/${item.id}`}>{title}</Link></h3></div>
      <RxStatusBadge status={status} tone={tone} />
      <p className="text-sm text-muted-foreground">{t("rxw.signedOn", { date: formatDate(item.signedAt ?? item.createdAt, i18n.language) })}{extras?.expiresAt ? ` · ${t("rxw.expiresOn", { date: formatDate(extras.expiresAt, i18n.language) })}` : ""}</p>
      {d.isLoading ? <div className="h-10 animate-pulse rounded-lg bg-muted" aria-hidden="true" /> : null}
      {d.error ? <p role="alert" className="text-sm text-destructive">{t("states.errorBody")}</p> : null}
      {Array.isArray(rx.items) && rx.items.length > 0 ? (
        <ul className="space-y-2" data-testid="rxw-items">
          {rx.items.map((m, i) => <li key={i} className="rounded-lg bg-muted px-3 py-2 text-sm"><b>{m.name ?? m.drug ?? "—"}</b>{[m.strength, m.dose ?? m.dosage, m.frequency, m.duration].filter(Boolean).length > 0 && <span className="text-muted-foreground"> · {[m.strength, m.dose ?? m.dosage, m.frequency, m.duration].filter(Boolean).join(" · ")}</span>}</li>)}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2" role="group" aria-label={title}>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(open === "view" ? null : "view")} aria-expanded={open === "view"}>{t("rxw.actions.view")}</Button>
        <Button type="button" size="sm" variant="outline" onClick={download}><Download aria-hidden="true" />{t("rxw.actions.download")}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen("qr")}><QrCode aria-hidden="true" />{t("rxw.actions.showQr")}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen("share")}><Share2 aria-hidden="true" />{t("rxw.actions.share")}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(open === "pharmacy" ? null : "pharmacy")} aria-expanded={open === "pharmacy"}>{t("rxw.actions.findPharmacy")}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(open === "schedule" ? null : "schedule")} aria-expanded={open === "schedule"}>{t("rxw.actions.schedule")}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(open === "history" ? null : "history")} aria-expanded={open === "history"}>{t("rxw.actions.history")}</Button>
      </div>
      {dlMsg ? <p role="status" className="text-sm text-muted-foreground" data-testid="rxw-dl-msg">{dlMsg}</p> : null}
      <p className="text-xs text-muted-foreground" data-testid="rxw-no-claim">{t("rxw.noClaim")}</p>

      {open === "view" ? <Panel id={`${uid}-v`} title={t("rxw.actions.view")}><p className="text-sm text-muted-foreground">{t(`rxw.statusHint.${status}`)}</p></Panel> : null}
      {open === "pharmacy" ? (
        <Panel id={`${uid}-p`} title={t("rxw.pharm.title")}>
          <p className="text-xs text-muted-foreground">{t("rxw.pharm.privacy")}</p>
          {!usable ? <p className="text-sm" data-testid="rxw-pharm-blocked">{t("rxw.pharm.notUsable")}</p> : (
            <>
              {(extras?.pharmacies ?? []).length === 0 ? <p className="text-sm text-muted-foreground">{t("rxw.pharm.empty")}</p> : (
                <ul className="space-y-1" data-testid="rxw-pharm-list">
                  {(extras?.pharmacies ?? []).map(toAvailabilityView).map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm" data-availability={p.availability}>
                      <bdi className="font-medium">{p.name}</bdi>
                      <span>{t(`rxw.pharm.${p.availability}`)}{p.pickup ? ` · ${t("rxw.pharm.pickup")}` : ""}{p.delivery ? ` · ${t("rxw.pharm.delivery")}` : ""}</span>
                    </li>
                  ))}
                </ul>
              )}
              <RxPharmacyChoice recordId={item.id} />
            </>
          )}
        </Panel>
      ) : null}
      {open === "schedule" ? <MedicationSchedule entries={extras?.schedule} /> : null}
      {open === "history" ? <MedicationHistory entries={extras?.history ?? []} /> : null}
      {usable ? (
        <div className="space-y-1" data-testid="rxw-refill" data-refill={rs}>
          {rs === "REQUESTABLE" ? (
            <>
              <p className="text-sm text-muted-foreground">{t("rxw.refill.requestable")}</p>
              <Button type="button" size="sm" disabled={refill.isPending || refill.isSuccess} onClick={() => refill.mutate()}>{t("rxw.actions.refill")}</Button>
              {refill.isSuccess ? <p role="status" className="text-sm">{t("rxw.refill.sent")}</p> : null}
              {refill.isError ? <p role="alert" className="text-sm text-destructive">{t("rxw.refill.failed")}</p> : null}
            </>
          ) : <p className="text-sm text-muted-foreground">{rs === "UNKNOWN" ? t("rxw.refill.unknown") : t("rxw.refill.notAvailable")}</p>}
        </div>
      ) : null}

      <Dialog open={open === "qr"} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent data-testid="rxw-qr-dialog">
          <DialogHeader><DialogTitle>{t("rxw.qr.title")}</DialogTitle><DialogDescription>{usable ? t("rxw.qr.hint") : t("rxw.qr.notUsable")}</DialogDescription></DialogHeader>
          {usable ? (verification ? <div className="flex flex-col items-center gap-2"><QrImage value={verification.qrPayload} size={224} /><p className="text-center text-xs text-muted-foreground">{t("rxw.qr.limited")}</p></div> : <p role="status" className="text-sm">{t("rxw.qr.loading")}</p>) : null}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(null)}>{t("rxw.qr.close")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={open === "share"} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent data-testid="rxw-share-dialog">
          <DialogHeader><DialogTitle>{t("rxw.share.title")}</DialogTitle><DialogDescription>{usable && verification ? t("rxw.share.body") : t("rxw.share.none")}</DialogDescription></DialogHeader>
          {copied ? <p role="status" className="text-sm">{t("rxw.share.copied")}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(null)}>{t("rxw.share.cancel")}</Button>
            {usable && verification ? <Button type="button" onClick={() => void copy()}>{t("rxw.share.copy")}</Button> : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}
