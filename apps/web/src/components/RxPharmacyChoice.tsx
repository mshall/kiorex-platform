import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Send, Store } from "lucide-react";
import { ApiError } from "@/api/errors";
import { useChooseRxPharmacy, useRxChoice, type RxPharmacy } from "@/api/rxChoice";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * eRx P2-5: the patient chooses which connected pharmacy receives this prescription, and may change it while nothing was dispensed.
 * The list is alphabetical and says so; it carries no price, rank, commission or sponsorship. Choosing always goes through a confirmation that states exactly what is shared.
 * The whole block is absent when the pharmacy vertical is not open to this patient (the API answers 403) or the prescription is not routable.
 */
export function RxPharmacyChoice({ recordId }: { recordId: string }) {
  const { t } = useTranslation();
  const q = useRxChoice(recordId); const choose = useChooseRxPharmacy(recordId);
  const [pick, setPick] = useState<RxPharmacy | null>(null);
  const [asking, setAsking] = useState<RxPharmacy | null>(null);
  if (q.isLoading || q.error || !q.data) return null;
  const d = q.data;
  if (d.prescription.state !== "ACTIVE") return <p className="text-sm text-muted-foreground" data-testid="rxc-withdrawn">{t(`rxc.state.${d.prescription.state}`)}</p>;
  const cur = d.chosen;
  const isCurrent = (p: RxPharmacy) => !!cur && cur.partnerId === p.partnerId && cur.pharmacyId === p.id;
  const withdrawn = (p: RxPharmacy) => d.withdrawnPartnerIds.includes(p.partnerId);
  const sameCompany = (p: RxPharmacy) => !!cur && cur.partnerId === p.partnerId && !isCurrent(p);
  const locked = !!cur && !d.canChange;
  const err = choose.error instanceof ApiError ? choose.error.code : choose.error ? "generic" : null;
  const confirm = () => { if (!asking) return; choose.mutate({ partnerId: asking.partnerId, pharmacyId: asking.id }, { onSuccess: () => { setAsking(null); setPick(null); } }); };
  return (
    <section className="space-y-3 border-t pt-4" aria-labelledby={`rxc-h-${recordId}`} data-testid="rxc-section">
      <h4 id={`rxc-h-${recordId}`} className="flex items-center gap-2 text-sm font-semibold"><Store className="h-4 w-4 text-ocean" aria-hidden="true" />{t("rxc.title")}</h4>
      {cur && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm" data-testid="rxc-current" data-handoff={cur.handoff}>
          {t("rxc.current", { name: cur.name ?? t("rxc.unknownName") })} <span className="font-medium" data-testid="rxc-status">{t(`rxc.handoff.${cur.handoff}`)}</span>
        </p>)}
      {locked && <p role="status" className="text-sm text-warning" data-testid="rxc-blocked" data-code={d.changeBlocked}>{t(`rxc.blocked.${d.changeBlocked ?? "RX_NOT_ACTIVE"}`)}</p>}
      {d.eligibleUnavailable ? <p className="text-sm text-muted-foreground" data-testid="rxc-unavailable">{t("rxc.unavailable")}</p>
        : !d.eligible.length ? <p className="text-sm text-muted-foreground" data-testid="rxc-none">{t("rxc.none")}</p> : (
          <fieldset disabled={locked} className="space-y-2">
            <legend className="mb-1 text-xs text-muted-foreground">{t("rxc.listNote")}</legend>
            {d.eligible.map((p) => {
              const off = locked || withdrawn(p) || sameCompany(p);
              return (
                <label key={`${p.partnerId}:${p.id}`} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${off ? "opacity-60" : ""}`} data-testid="rxc-option" data-partner={p.partnerId} data-pharmacy={p.id}>
                  <input type="radio" name={`rxc-${recordId}`} className="h-4 w-4" disabled={off || isCurrent(p)} checked={pick?.id === p.id && pick.partnerId === p.partnerId} onChange={() => setPick(p)} />
                  <span className="min-w-0 flex-1"><bdi className="font-medium">{p.name}</bdi>
                    <span className="block text-xs text-muted-foreground">{[p.pickup ? t("rxc.pickup") : null, p.deliveryEnabled ? t("rxc.delivery") : null].filter(Boolean).join(" · ")}{isCurrent(p) ? ` · ${t("rxc.chosenTag")}` : withdrawn(p) ? ` · ${t("rxc.withdrawnTag")}` : sameCompany(p) ? ` · ${t("rxc.sameCompanyTag")}` : ""}</span></span>
                </label>);
            })}
          </fieldset>)}
      <Button type="button" size="sm" disabled={!pick || locked} onClick={() => setAsking(pick)} data-testid="rxc-choose"><Send aria-hidden="true" />{cur ? t("rxc.change") : t("rxc.choose")}</Button>
      {err && !asking && <p role="alert" className="text-sm text-destructive" data-testid="rxc-error">{t(`rxc.err.${err}`, { defaultValue: t("rxc.err.generic") })}</p>}
      <Dialog open={!!asking} onOpenChange={(o) => { if (!o) { setAsking(null); choose.reset(); } }}>
        <DialogContent data-testid="rxc-confirm-dialog">
          <DialogHeader>
            <DialogTitle>{t("rxc.confirmTitle", { name: asking?.name ?? "" })}</DialogTitle>
            <DialogDescription>{t("rxc.confirmBody")}</DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1 ps-5 text-sm" data-testid="rxc-share-list" aria-label={t("rxc.sharedLabel")}>
            {d.dataShared.map((c) => <li key={c} data-share={c}>{t(`rxc.shared.${c}`)}</li>)}
          </ul>
          <p className="text-sm text-muted-foreground">{t("rxc.notShared")}</p>
          {cur && !isCurrent(asking ?? ({} as RxPharmacy)) && <p className="rounded-lg bg-muted px-3 py-2 text-sm" data-testid="rxc-change-note">{t("rxc.changeNote", { name: cur.name ?? t("rxc.unknownName") })}</p>}
          {err && <p role="alert" className="text-sm text-destructive" data-testid="rxc-error">{t(`rxc.err.${err}`, { defaultValue: t("rxc.err.generic") })}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setAsking(null); choose.reset(); }}>{t("rxc.cancel")}</Button>
            <Button onClick={confirm} disabled={choose.isPending} data-testid="rxc-confirm">{t("rxc.confirm")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
