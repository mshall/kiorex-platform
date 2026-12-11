import { type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ApiError } from "@/api/errors";
import { useRaAct, useRaAdvice, useRaAgreements, type Trace } from "@/api/revenueAssurance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SOURCES = ["KIOREX_MARKETPLACE", "AGENCY_DIRECT", "PROVIDER_DIRECT", "REFERRAL", "OTHER"];
const FEE_TYPES = ["FIXED", "PERCENTAGE", "TIERED", "MILESTONE"];
const e = encodeURIComponent;

type Field = { name: string; type?: string; options?: string[]; optional?: boolean };

/** One command, one form. The API enforces roles, step-up and the second person; a refusal shows its code. */
function Command({ title, fields, build, path, id, children }: { title: string; fields: Field[]; path: (v: Record<string, string>) => string; build: (v: Record<string, string>) => unknown; id: string; children?: ReactNode }) {
  const { t } = useTranslation();
  const act = useRaAct();
  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const v = Object.fromEntries([...new FormData(ev.currentTarget)].map(([k, x]) => [k, String(x).trim()]));
    act.mutate({ path: path(v), body: build(v) }, {
      onSuccess: () => toast.success(t("ra.done")),
      onError: (err) => toast.error(t("ra.actionFailed", { code: err instanceof ApiError ? err.code : "NETWORK" })),
    });
  };
  return (
    <form className="space-y-2 rounded-lg border p-3" onSubmit={submit} data-testid={`ra-cmd-${id}`}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="flex flex-wrap items-end gap-2">
        {fields.map((f) => (
          <div key={f.name} className="space-y-1">
            <Label htmlFor={`${id}-${f.name}`}>{t(`ra.field.${f.name}`)}</Label>
            {f.options ? (
              <select id={`${id}-${f.name}`} name={f.name} className="h-9 w-40 rounded-md border bg-background px-2 text-sm">{f.options.map((o) => <option key={o} value={o}>{o}</option>)}</select>
            ) : (
              <Input id={`${id}-${f.name}`} name={f.name} type={f.type ?? "text"} step={f.type === "number" ? "0.01" : undefined} dir="ltr" className="w-40" required={!f.optional} />
            )}
          </div>
        ))}
        <Button type="submit" size="sm" disabled={act.isPending}>{title}</Button>
      </div>
      {children}
    </form>
  );
}

const minor = (v: string) => Math.round(Number(v) * 100);

export function CaseCommands({ trace }: { trace: Trace }) {
  const { t, i18n } = useTranslation();
  const caseId = trace.case.id;
  const advice = useRaAdvice(caseId, i18n.language.startsWith("ar") ? "ar" : "en");
  const feeIds = trace.fees.map((f) => f.id);
  return (
    <div className="space-y-3">
      {advice.data ? (
        <div className="space-y-1 rounded-lg border p-3 text-sm" data-testid="ra-advisor">
          <h3 className="font-semibold">{t("ra.advisor.title")}</h3>
          <p className="text-xs text-muted-foreground">{t(!advice.data.narrative ? "ra.advisor.rules" : advice.data.narrative.badge === "MOCK" ? "ra.advisor.mock" : "ra.advisor.ai")}</p>
          {advice.data.narrative ? <p>{advice.data.narrative.text}</p> : null}
          <p>{t("ra.advisor.completion")}: {advice.data.completion.confidence} · {t("ra.advisor.findings")}: {advice.data.findings.length}</p>
          <ul className="list-disc ps-5">{advice.data.steps.map((s) => <li key={s}>{t(`ra.step.${s}`, { defaultValue: s })}</li>)}</ul>
        </div>
      ) : null}
      {trace.parties?.length ? (
        <p className="text-xs text-muted-foreground">{trace.parties.map((p) => <span key={p.ref} className="me-3"><bdi>{p.ref}</bdi> → <bdi>{p.canonicalId ?? t("ra.unmapped")}</bdi></span>)}</p>
      ) : null}
      {trace.directPayments?.length ? (
        <Command id="direct" title={t("ra.cmd.direct")} path={(v) => `direct-payments/${e(v.directPaymentId!)}/decision`}
          fields={[{ name: "directPaymentId", options: trace.directPayments.map((p) => p.id) }, { name: "decision", options: ["APPROVE", "REJECT"] }]} build={(v) => ({ approve: v.decision === "APPROVE" })}>
          <ul className="text-xs">{trace.directPayments.map((p) => <li key={p.id}><bdi>{p.id}</bdi> · <bdi>{p.partyRef}</bdi> · <bdi dir="ltr">{(p.amountMinor / 100).toFixed(2)} {p.currency}</bdi> · {p.state} · {p.patientAnswer ?? t("ra.unknown")}</li>)}</ul>
        </Command>
      ) : null}
      <Command id="attribution" title={t("ra.cmd.attribution")} path={() => `cases/${e(caseId)}/attribution`}
        fields={[{ name: "source", options: SOURCES }, { name: "originatingOrgRef", optional: true }, { name: "evidenceSource" }, { name: "evidenceRef" }]}
        build={(v) => ({ source: v.source, ...(v.originatingOrgRef ? { originatingOrgRef: v.originatingOrgRef } : {}), evidenceSource: v.evidenceSource, evidenceRef: v.evidenceRef })} />
      <Command id="correction" title={t("ra.cmd.correction")} path={() => `cases/${e(caseId)}/attribution/corrections`}
        fields={[{ name: "proposedSource", options: SOURCES }, { name: "reason" }, { name: "evidenceRef" }]} build={(v) => v} />
      <Command id="fee" title={t("ra.cmd.postFee")} path={() => `cases/${e(caseId)}/fees`} fields={[{ name: "agreementKey" }]} build={(v) => v} />
      {feeIds.length ? (
        <>
          <Command id="invoice" title={t("ra.cmd.invoice")} path={(v) => `fees/${e(v.feeId!)}/invoice`} fields={[{ name: "feeId", options: feeIds }, { name: "invoiceRef" }]} build={(v) => ({ invoiceRef: v.invoiceRef })} />
          <Command id="approve-invoice" title={t("ra.cmd.approveInvoice")} path={(v) => `fees/${e(v.feeId!)}/invoice/approve`} fields={[{ name: "feeId", options: feeIds }]} build={() => ({})} />
          <Command id="collect" title={t("ra.cmd.collect")} path={(v) => `fees/${e(v.feeId!)}/collections`} fields={[{ name: "feeId", options: feeIds }, { name: "amount", type: "number" }, { name: "evidenceRef" }]} build={(v) => ({ amountMinor: minor(v.amount!), evidenceRef: v.evidenceRef })} />
          <Command id="adjust" title={t("ra.cmd.adjust")} path={(v) => `fees/${e(v.feeId!)}/adjustments`} fields={[{ name: "feeId", options: feeIds }, { name: "kind", options: ["WAIVE", "REVERSE", "WRITE_OFF"] }, { name: "reason" }]} build={(v) => ({ kind: v.kind, reason: v.reason })} />
          <Command id="approve-adjust" title={t("ra.cmd.approveAdjust")} path={(v) => `fees/${e(v.feeId!)}/adjustments/approve`} fields={[{ name: "feeId", options: feeIds }]} build={() => ({})} />
        </>
      ) : null}
    </div>
  );
}

export function AgreementsPanel() {
  const { t } = useTranslation();
  const list = useRaAgreements();
  return (
    <div className="space-y-3">
      <ul className="space-y-1 text-sm">
        {(list.data ?? []).map((a) => (
          <li key={a.id}><bdi>{a.agreementKey}</bdi> v{a.version} · <bdi>{a.payerPartyRef}</bdi> · {a.feeType} · {a.status} · <code dir="ltr">{a.id}</code></li>
        ))}
      </ul>
      <Command id="agreement" title={t("ra.cmd.draftAgreement")} path={() => "agreements"}
        fields={[{ name: "agreementKey" }, { name: "providerPartyRef" }, { name: "payerPartyRef" }, { name: "partnerKind", options: ["HOSPITAL", "AGENCY", "PRACTITIONER", "PARTNER"] }, { name: "market" }, { name: "currency" }, { name: "feeType", options: FEE_TYPES }, { name: "coveredSources" }, { name: "basisComponents", optional: true }, { name: "terms" }, { name: "signedDocumentRef" }, { name: "signedDocumentHash" }, { name: "legalApprovalRef", optional: true }, { name: "effectiveFrom", type: "date" }, { name: "effectiveTo", type: "date", optional: true }]}
        build={(v) => {
          const list = (x?: string) => (x ?? "").split(",").map((s) => s.trim()).filter(Boolean);
          let terms: unknown; try { terms = JSON.parse(v.terms!); } catch { terms = null; } // the API refuses it with its own code
          return { ...v, coveredSources: list(v.coveredSources), basisComponents: list(v.basisComponents), terms, legalApprovalRef: v.legalApprovalRef || undefined, effectiveTo: v.effectiveTo || undefined };
        }}>
        <p className="text-xs text-muted-foreground">{t("ra.termsHint")}</p>
      </Command>
      <Command id="approve-agreement" title={t("ra.cmd.approveAgreement")} path={(v) => `agreements/${e(v.agreementId!)}/approve`} fields={[{ name: "agreementId" }]} build={() => ({})} />
      <Command id="advance" title={t("ra.cmd.advance")} path={(v) => `investigations/${e(v.investigationId!)}/advance`} fields={[{ name: "investigationId" }, { name: "to" }, { name: "note" }]} build={(v) => ({ to: v.to, note: v.note })} />
    </div>
  );
}
