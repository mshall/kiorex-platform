import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MT, useGet, type Named } from "@/api/medicalTravel";
import { ActionButton, ActionForm, Rows, Section, nameOf, useArabic, useStatus, when } from "./shared";

const RA = "/api/v1/revenue-assurance/partner";
const EVIDENCE = ["HOSPITAL_ADMISSION", "PROCEDURE_COMPLETED", "DISCHARGE_RECORDED", "INVOICE_ISSUED", "PAYMENT_RECEIVED", "REFUND_RECORDED"];
const PRODUCTS = ["CLINIC", "NURSE", "LAB", "RADIOLOGY", "PHARMACY", "DENTAL"];
const SERVICES = ["CONSULTATION", "LAB_TEST", "IMAGING", "MEDICINE_FULFILMENT", "NURSING_VISIT", "DENTAL_VISIT"];

interface Coordination { id: string; product: string; providerOrgRef: string; service: string; preferredAt: string | null; scheduledAt: string | null; status: string; agency?: Named | null }

function Line({ c }: { c: Coordination }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const at = c.scheduledAt ?? c.preferredAt;
  return <p><span className="font-medium">{t(`mt.coord.service.${c.service}`)}</span> · {t(`mt.coord.product.${c.product}`)}{at ? ` · ${when(at, ar)}` : ""} · {status(c.status)}</p>;
}

export function AgencyCoordination({ base, tripId }: { base: string; tripId: string }) {
  const { t } = useTranslation();
  const q = useGet<Array<Coordination & { tripId: string }>>(`${base}/coordinations`);
  const rows = (q.data ?? []).filter((c) => c.tripId === tripId);
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">{t("mt.coord.title")}</h3>
      <p className="text-xs text-muted-foreground">{t("mt.coord.note")}</p>
      {rows.map((c) => <Line key={c.id} c={c} />)}
      <ActionForm path={`${base}/trips/${tripId}/coordinations`} submit={t("mt.coord.ask")} fields={[
        { name: "product", label: t("mt.coord.provider"), type: "select", required: true, options: PRODUCTS.map((p) => [p, t(`mt.coord.product.${p}`)]) },
        { name: "providerOrgRef", label: t("mt.coord.orgRef"), required: true },
        { name: "service", label: t("mt.coord.what"), type: "select", required: true, options: SERVICES.map((s) => [s, t(`mt.coord.service.${s}`)]) },
        { name: "preferredAt", label: t("mt.coord.preferred"), type: "datetime" },
      ]} />
    </div>
  );
}

export function PatientCoordination() {
  const { t } = useTranslation();
  const ar = useArabic();
  const q = useGet<Coordination[]>(`${MT}/coordinations`);
  if (!q.data?.length) return null;
  return (
    <Section title={t("mt.coord.yours")}>
      <Rows query={q} empty={t("mt.empty")} render={(c) => (
        <>
          <p><bdi>{nameOf(c.agency, ar)}</bdi></p>
          <Line c={c} />
          <div className="flex gap-2">
            {c.status === "AWAITING_PATIENT" && <ActionButton variant="default" path={`${MT}/coordinations/${c.id}/consent`} body={{ agree: true }}>{t("mt.coord.agree")}</ActionButton>}
            {["AWAITING_PATIENT", "REQUESTED", "ACCEPTED"].includes(c.status) && <ActionButton path={`${MT}/coordinations/${c.id}/consent`} body={{ agree: false }}>{t("mt.coord.withdraw")}</ActionButton>}
          </div>
        </>
      )} />
    </Section>
  );
}

interface Overview { cases: Array<{ caseId: string; externalRef: string | null }> }
interface Statement { id: string; status: string; periodStart: string; periodEnd: string; closingMinor: number; currency: string }

/** A hospital's completion reports and periodic statements. Nothing shows for a facility with no agreement. */
export function HospitalReporting({ partyRef, currency }: { partyRef: string; currency: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const overview = useGet<Overview>(`${RA}/${encodeURIComponent(partyRef)}/overview`);
  const statements = useGet<Statement[]>(overview.data ? `${RA}/${encodeURIComponent(partyRef)}/statements` : null);
  const [caseId, setCase] = useState("");
  if (!overview.data) return null;
  const cases = overview.data.cases;
  return (
    <>
      <Section title={t("mt.report.evidence")} id="mt-evidence">
        {cases.length === 0 ? <p className="text-sm text-muted-foreground">{t("mt.report.noCases")}</p> : (
          <>
            <select className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm" aria-label={t("mt.report.case")} value={caseId} onChange={(e) => setCase(e.target.value)}>
              <option value="">{t("mt.report.case")}</option>
              {cases.map((c) => <option key={c.caseId} value={c.caseId}>{c.externalRef ?? c.caseId}</option>)}
            </select>
            {caseId && <ActionForm path={`${RA}/cases/${encodeURIComponent(caseId)}/evidence`} submit={t("mt.report.send")} fields={[
              { name: "category", label: t("mt.report.what"), type: "select", required: true, options: EVIDENCE.map((c) => [c, t(`mt.report.category.${c}`)]) },
              { name: "occurredAt", label: t("mt.report.when"), type: "datetime", required: true },
              { name: "originRef", label: t("mt.report.origin"), required: true },
              { name: "evidenceRef", label: t("mt.report.reference"), required: true },
            ]} />}
          </>
        )}
      </Section>
      <Section title={t("mt.report.statements")} id="mt-statements">
        <Rows query={statements} empty={t("mt.empty")} render={(s) => (
          <p>{when(s.periodStart, ar)} – {when(s.periodEnd, ar)} · <bdi dir="ltr">{(s.closingMinor / 100).toFixed(2)} {s.currency}</bdi> · {status(s.status)}</p>
        )} />
        {cases.length > 0 && <StatementForm partyRef={partyRef} currency={currency} cases={cases} />}
      </Section>
    </>
  );
}

function StatementForm({ partyRef, currency, cases }: { partyRef: string; currency: string; cases: Overview["cases"] }) {
  const { t } = useTranslation();
  const [lines, setLines] = useState<Record<string, { feeMinor: string; paidMinor: string }>>({});
  const [opening, setOpening] = useState("0");
  const minor = (v: string) => Math.round(Number(v || 0) * 100);
  const chosen = Object.entries(lines).map(([caseRef, l]) => ({ caseRef, serviceCompleted: true, feeMinor: minor(l.feeMinor), paidMinor: minor(l.paidMinor) }));
  const closingMinor = minor(opening) + chosen.reduce((a, l) => a + l.feeMinor - l.paidMinor, 0);
  const input = "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";
  return (
    <div className="space-y-3">
      <label className="block text-sm">{t("mt.report.opening")}<input className={input} type="number" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} /></label>
      {cases.map((c) => {
        const l = lines[c.caseId];
        return (
          <fieldset key={c.caseId} className="space-y-1">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={!!l} onChange={(e) => setLines((all) => { const next = { ...all }; if (e.target.checked) next[c.caseId] = { feeMinor: "", paidMinor: "" }; else delete next[c.caseId]; return next; })} /><bdi>{c.externalRef ?? c.caseId}</bdi></label>
            {l && <div className="grid gap-2 sm:grid-cols-2">{(["feeMinor", "paidMinor"] as const).map((k) => <label key={k} className="block text-xs">{t(`mt.report.${k}`)}<input className={input} type="number" min={0} step="0.01" value={l[k]} onChange={(e) => setLines((all) => ({ ...all, [c.caseId]: { ...l, [k]: e.target.value } }))} /></label>)}</div>}
          </fieldset>
        );
      })}
      <p className="text-sm">{t("mt.report.closing")}: <bdi dir="ltr">{(closingMinor / 100).toFixed(2)} {currency}</bdi></p>
      <ActionForm path={`${RA}/statements`} submit={t("mt.report.submit")} extra={{ partnerRef: partyRef, currency, openingMinor: minor(opening), closingMinor, lines: chosen }} fields={[
        { name: "periodStart", label: t("mt.report.from"), type: "date", required: true },
        { name: "periodEnd", label: t("mt.report.to"), type: "date", required: true },
      ]} />
    </div>
  );
}
