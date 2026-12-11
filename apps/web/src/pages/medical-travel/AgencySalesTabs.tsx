import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Button } from "@/components/ui/button";
import { SC, useGet, type Combination, type Named, type Procedure } from "@/api/medicalTravel";
import { ActionButton, ActionForm, Rows, Section, currencyOf, money, nameOf, useArabic, useStatus, when, type Field } from "./shared";
import { AgencyDocuments } from "./extras";
import type { Agency } from "./AgencyPortalPage";

export const profileFields = (t: TFunction): Field[] => [
  { name: "legalName", label: t("mt.agency.legalName"), required: true },
  { name: "nameEn", label: t("mt.agency.nameEn"), required: true },
  { name: "nameAr", label: t("mt.agency.nameAr"), required: true },
  { name: "country", label: t("mt.agency.country"), required: true },
  { name: "licenceAuthority", label: t("mt.agency.licenceAuthority"), required: true },
  { name: "licenceNumber", label: t("mt.agency.licenceNumber"), required: true },
  { name: "licenceValidTo", label: t("mt.agency.licenceValidTo"), type: "date", required: true },
  { name: "insuranceEvidenceRef", label: t("mt.agency.insurance") },
  { name: "languages", label: t("mt.agency.languages"), type: "list" },
  { name: "destinations", label: t("mt.agency.destinations"), type: "list" },
  { name: "sourceMarkets", label: t("mt.agency.sourceMarkets"), type: "list" },
  { name: "services", label: t("mt.agency.services"), type: "list" },
  { name: "supportContact", label: t("mt.agency.support") },
  { name: "operatingMode", label: t("mt.agency.mode"), type: "select", required: true, options: [["STANDALONE", t("mt.mode.STANDALONE")], ["MARKETPLACE", t("mt.mode.MARKETPLACE")], ["WHITE_LABEL", t("mt.mode.WHITE_LABEL")], ["ENTERPRISE", t("mt.mode.ENTERPRISE")]] },
];

const ROLE_OPTIONS = (t: TFunction): Array<[string, string]> => ["ADMIN", "SALES", "COORDINATOR", "OPERATIONS", "TRAVEL", "DISPATCH", "FINANCE", "SUPPORT", "DRIVER", "OWNER"].map((r) => [r, t(`mt.role.${r}`)]);

export function OverviewTab({ base, agency }: { base: string; agency: Agency }) {
  const { t } = useTranslation();
  const status = useStatus();
  const members = useGet<Array<{ id: string; sub: string; name: string; role: string; active: boolean }>>(`${base}/members`);
  const manage = agency.myRole === "OWNER" || agency.myRole === "ADMIN";
  return (
    <div className="space-y-4">
      <Section title={t("mt.agency.qualification")}>
        <p className="text-sm">{status(agency.status)} · {t(`mt.mode.${agency.operatingMode}`)}{agency.statusReason ? ` · ${agency.statusReason}` : ""}</p>
        {manage && (agency.status === "DRAFT" || agency.status === "REJECTED") && <ActionButton variant="default" path={`${base}/submit`}>{t("mt.agency.submit")}</ActionButton>}
        <p className="text-xs text-muted-foreground">{t("mt.agency.approvalNote")}</p>
      </Section>
      {manage && (
        <Section title={t("mt.agency.updateProfile")}>
          <ActionForm path={base} method="PATCH" submit={t("mt.save")} fields={profileFields(t).map((f) => ({ ...f, required: false }))} />
        </Section>
      )}
      <Section title={t("mt.agency.members")}>
        <Rows query={members} empty={t("mt.empty")} render={(m) => <p><bdi className="font-medium">{m.name || m.sub}</bdi> · {t(`mt.role.${m.role}`)}{m.active ? "" : ` · ${t("mt.inactive")}`}</p>} />
        {manage && <ActionForm path={`${base}/members`} method="PUT" submit={t("mt.agency.addMember")} fields={[
          { name: "sub", label: t("mt.agency.accountId"), required: true },
          { name: "name", label: t("mt.name") },
          { name: "role", label: t("mt.agency.role"), type: "select", required: true, options: ROLE_OPTIONS(t) },
        ]} />}
      </Section>
    </div>
  );
}

export function PartnersTab({ base, market = "EG" }: { base: string; market?: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const [kind, setKind] = useState("FACILITY");
  const [also, setAlso] = useState("");
  const agreements = useGet<Array<{ id: string; status: string; counterpartyKind: string; counterpartyId: string; version: number; validFrom: string; validTo: string | null }>>(`${base}/agreements`);
  const surgeons = useGet<Named[]>(`${SC}/surgeons?market=${market}`);
  const hospitals = useGet<Named[]>(`${SC}/hospitals?market=${market}`);
  const label = (id: string) => nameOf([...(surgeons.data ?? []), ...(hospitals.data ?? [])].find((x) => x.id === id), ar) || id;
  const parties = (kind === "PRACTITIONER" ? surgeons.data : hospitals.data) ?? [];
  return (
    <Section title={t("mt.partners.title")}>
      <Rows query={agreements} empty={t("mt.empty")} render={(a) => (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p><bdi className="font-medium">{label(a.counterpartyId)}</bdi> · {t(`mt.party.${a.counterpartyKind}`)} · v{a.version} · {status(a.status)} · {when(a.validFrom, ar)}</p>
          {(a.status === "ACTIVE" || a.status === "PROPOSED") && <ActionButton path={`${base}/agreements/${a.id}/terminate`} body={{ reason: t("mt.partners.terminatedByAgency") }}>{t("mt.partners.terminate")}</ActionButton>}
        </div>
      )} />
      <select className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm" aria-label={t("mt.partners.kind")} value={kind} onChange={(e) => setKind(e.target.value)}>
        {["FACILITY", "FACILITY_GROUP", "PRACTITIONER"].map((k) => <option key={k} value={k}>{t(`mt.party.${k}`)}</option>)}
      </select>
      <select className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm" aria-label={t("mt.partners.also")} value={also} onChange={(e) => setAlso(e.target.value)}>
        <option value="">{t("mt.partners.also")}</option>
        {(surgeons.data ?? []).map((p) => <option key={p.id} value={`PRACTITIONER|${p.id}`}>{nameOf(p, ar)}</option>)}
        {(hospitals.data ?? []).map((p) => <option key={p.id} value={`FACILITY|${p.id}`}>{nameOf(p, ar)}</option>)}
      </select>
      <ActionForm path={`${base}/agreements`} submit={t("mt.partners.propose")} extra={{ counterpartyKind: kind, ...(also ? { parties: [{ partyKind: also.split("|")[0], partyId: also.split("|")[1] }] } : {}) }} fields={[
        { name: "counterpartyId", label: t("mt.partners.counterparty"), type: "select", required: true, options: parties.map((p) => [p.id, nameOf(p, ar)]) },
        { name: "validFrom", label: t("mt.validFrom"), type: "date", required: true },
        { name: "validTo", label: t("mt.validTo"), type: "date" },
        ...(kind === "PRACTITIONER" ? [] : [{ name: "coversPractitionerServices", label: t("mt.partners.covers"), type: "checkbox" as const }]),
        { name: "settlementSchedule", label: t("mt.partners.settlement") },
        { name: "cancellationPolicy", label: t("mt.market.cancellation") },
      ]} />
      <p className="text-xs text-muted-foreground">{t("mt.partners.note")}</p>
    </Section>
  );
}

const KINDS = ["PROCEDURE", "DIAGNOSTICS", "HOSPITAL_STAY", "AIRPORT_RECEPTION", "ACCOMMODATION", "TRANSPORT", "INTERPRETER", "COMPANION", "COORDINATOR", "RECOVERY", "RETURN_JOURNEY", "POST_RETURN", "OTHER"];

export function PackagesTab({ base, agencyId, market = "EG" }: { base: string; agencyId: string; market?: string }) {
  const currency = currencyOf(market);
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const packages = useGet<Array<{ id: string; titleEn: string; titleAr: string; status: string; version: number; priceMinor: number; currency: string; procedureId: string; componentsJson: unknown[] }>>(`${base}/packages`);
  const procedures = useGet<Procedure[]>(`/api/v1/surgical-care/procedures?market=${market}`);
  const [procedureId, setProcedure] = useState("");
  const combos = useGet<{ combinations: Combination[] }>(procedureId ? `${SC}/procedures/${procedureId}?market=${market}` : null);
  const [parts, setParts] = useState<Array<Record<string, unknown>>>([]);
  const [draft, setDraft] = useState({ kind: "PROCEDURE", description: "", price: "", cost: "", responsible: "AGENCY" });
  const [option, setOption] = useState("");
  const suppliers = useGet<Array<{ id: string; name: string }>>(`${base}/suppliers`);
  const [practitionerId, facilityId] = option.split("|");
  const addPart = () => {
    const [responsibleKind, ref] = draft.responsible.split("|");
    setParts((p) => [...p, {
      componentId: `c${p.length + 1}`, kind: draft.kind, description: draft.description || t(`mt.kind.${draft.kind}`), inclusion: "INCLUDED", responsibleKind,
      ...(responsibleKind === "SUPPLIER" ? { supplierRef: ref } : responsibleKind === "FACILITY" ? { responsibleRef: facilityId } : responsibleKind === "PRACTITIONER" ? { responsibleRef: practitionerId } : { responsibleRef: agencyId }),
      unitPriceMinor: Math.round(Number(draft.price || 0) * 100), ...(draft.cost ? { internalCostMinor: Math.round(Number(draft.cost) * 100) } : {}),
    }]);
    setDraft((d) => ({ ...d, description: "", price: "", cost: "" }));
  };
  const input = "h-11 rounded-xl border border-input bg-card px-3 text-sm";
  return (
    <div className="space-y-4">
      <Section title={t("mt.tab.packages")}>
        <Rows query={packages} empty={t("mt.empty")} render={(p) => (
          <>
            <p><bdi className="font-medium">{ar ? p.titleAr : p.titleEn}</bdi> · v{p.version} · {status(p.status)} · {money(p.priceMinor, p.currency, ar)}</p>
            <div className="flex flex-wrap gap-2">
              {p.status === "DRAFT" && <ActionButton path={`${base}/packages/${p.id}/submit`}>{t("mt.packages.submit")}</ActionButton>}
              {p.status === "PUBLISHED" && <ActionButton path={`${base}/packages/${p.id}/new-version`}>{t("mt.packages.newVersion")}</ActionButton>}
              {(p.status === "PUBLISHED" || p.status === "SUBMITTED") && <ActionButton path={`${base}/packages/${p.id}/withdraw`}>{t("mt.packages.withdraw")}</ActionButton>}
            </div>
          </>
        )} />
      </Section>
      <Section title={t("mt.packages.build")}>
        <select className={`w-full ${input}`} aria-label={t("mt.procedure")} value={procedureId} onChange={(e) => { setProcedure(e.target.value); setOption(""); }}>
          <option value="">{t("mt.procedure")}</option>
          {(procedures.data ?? []).map((p) => <option key={p.procedureId} value={p.procedureId}>{nameOf(p, ar)}</option>)}
        </select>
        <select className={`w-full ${input}`} aria-label={t("mt.packages.option")} value={option} onChange={(e) => setOption(e.target.value)}>
          <option value="">{t("mt.packages.option")}</option>
          {(combos.data?.combinations ?? []).map((c) => <option key={`${c.practitioner.id}|${c.facility.id}`} value={`${c.practitioner.id}|${c.facility.id}`}>{nameOf(c.practitioner, ar)} — {nameOf(c.facility, ar)}</option>)}
        </select>
        <div className="grid gap-2 sm:grid-cols-5">
          <select className={input} aria-label={t("mt.packages.component")} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
            {KINDS.map((k) => <option key={k} value={k}>{t(`mt.kind.${k}`)}</option>)}
          </select>
          <select className={input} aria-label={t("mt.responsible")} value={draft.responsible} onChange={(e) => setDraft({ ...draft, responsible: e.target.value })}>
            <option value="AGENCY">{t("mt.party.AGENCY")}</option>
            <option value="FACILITY">{t("mt.party.FACILITY")}</option>
            <option value="PRACTITIONER">{t("mt.party.PRACTITIONER")}</option>
            {(suppliers.data ?? []).map((s) => <option key={s.id} value={`SUPPLIER|${s.id}`}>{s.name}</option>)}
          </select>
          <input className={input} aria-label={t("mt.packages.price")} placeholder={t("mt.packages.price")} type="number" min={0} value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
          <input className={input} aria-label={t("mt.packages.cost")} placeholder={t("mt.packages.cost")} type="number" min={0} value={draft.cost} onChange={(e) => setDraft({ ...draft, cost: e.target.value })} />
          <Button type="button" variant="outline" onClick={addPart}>{t("mt.add")}</Button>
        </div>
        <ul className="text-sm">{parts.map((p) => <li key={String(p.componentId)}>{t(`mt.kind.${String(p.kind)}`)} · {t(`mt.party.${String(p.responsibleKind)}`)} · {money(Number(p.unitPriceMinor), currency, ar)}</li>)}</ul>
        <ActionForm path={`${base}/packages`} submit={t("mt.packages.saveDraft")} onDone={() => setParts([])}
          extra={{ procedureId, market, currency, components: parts, options: option ? [{ practitionerId, facilityId }] : [] }}
          fields={[
            { name: "titleEn", label: t("mt.packages.titleEn"), required: true },
            { name: "titleAr", label: t("mt.packages.titleAr"), required: true },
            { name: "priceValidTo", label: t("mt.market.validTo"), type: "date" },
            { name: "discountMinor", label: t("mt.packages.discount"), type: "money" },
            { name: "cancellationTerms", label: t("mt.market.cancellation") },
            { name: "refundTerms", label: t("mt.packages.refund") },
            { name: "accommodationCategory", label: t("mt.packages.accommodation") },
            { name: "transportCategory", label: t("mt.packages.transport") },
          ]} />
        <p className="text-xs text-muted-foreground">{t("mt.packages.note")}</p>
      </Section>
    </div>
  );
}

export function RequestsTab({ base, market = "EG" }: { base: string; market?: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const requests = useGet<Array<{ id: string; status: string; patientName: string | null; procedureId: string; sourceCountry: string; language: string; coordinatorSub: string | null; quotations: Array<{ id: string; revision: number; status: string; totalMinor: number; currency: string }> }>>(`${base}/inquiries`);
  return (
    <Section title={t("mt.tab.requests")}>
      <Rows query={requests} empty={t("mt.empty")} render={(r) => (
        <>
          <p><bdi className="font-medium">{r.patientName ?? "—"}</bdi> · {r.procedureId} · {r.sourceCountry} · {status(r.status)}</p>
          <ul>{r.quotations.map((q) => <li key={q.id}>v{q.revision} · {money(q.totalMinor, q.currency, ar)} · {status(q.status)}</li>)}</ul>
          <AgencyDocuments base={base} inquiryId={r.id} />
          {(r.status === "OPEN" || r.status === "QUOTED") && <QuoteForm base={base} inquiryId={r.id} procedureId={r.procedureId} market={market} />}
        </>
      )} />
    </Section>
  );
}

function QuoteForm({ base, inquiryId, procedureId, market }: { base: string; inquiryId: string; procedureId: string; market: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const [open, setOpen] = useState(false);
  const [option, setOption] = useState("");
  const [amount, setAmount] = useState("");
  const combos = useGet<{ combinations: Combination[] }>(open ? `${SC}/procedures/${procedureId}?market=${market}` : null);
  const [practitionerId, facilityId] = option.split("|");
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{t("mt.quote.new")}</Button>;
  const input = "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <select className={input} aria-label={t("mt.packages.option")} value={option} onChange={(e) => setOption(e.target.value)}>
        <option value="">{t("mt.packages.option")}</option>
        {(combos.data?.combinations ?? []).map((c) => <option key={`${c.practitioner.id}|${c.facility.id}`} value={`${c.practitioner.id}|${c.facility.id}`}>{nameOf(c.practitioner, ar)} — {nameOf(c.facility, ar)}</option>)}
      </select>
      <input className={input} type="number" min={0} aria-label={t("mt.market.total")} placeholder={t("mt.market.total")} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <ActionForm path={`${base}/inquiries/${inquiryId}/quotations`} submit={t("mt.quote.send")} onDone={() => setOpen(false)}
        extra={{ practitionerId, facilityId, currency: currencyOf(market), lines: [{ description: t("mt.quote.line"), kind: "PROCEDURE", responsibleKind: "AGENCY", quantity: 1, unitPriceMinor: Math.round(Number(amount || 0) * 100) }] }}
        fields={[
          { name: "validUntil", label: t("mt.market.validTo"), type: "date", required: true },
          { name: "cancellationTerms", label: t("mt.market.cancellation"), required: true },
          { name: "refundTerms", label: t("mt.packages.refund"), required: true },
        ]} />
    </div>
  );
}

export function CrmTab({ base }: { base: string }) {
  const { t } = useTranslation();
  const status = useStatus();
  const q = useGet<{ leads: Array<{ id: string; name: string; phone: string | null; status: string; source: string }>; funnel: Record<string, number> }>(`${base}/leads`);
  return (
    <div className="space-y-4">
      <Section title={t("mt.crm.title")}>
        <p className="text-xs text-muted-foreground">{t("mt.crm.private")}</p>
        <p className="text-sm">{Object.entries(q.data?.funnel ?? {}).map(([k, v]) => `${status(k)}: ${v}`).join(" · ")}</p>
        <Rows query={{ ...q, data: q.data?.leads }} empty={t("mt.empty")} render={(l) => (
          <>
            <p><bdi className="font-medium">{l.name}</bdi> · <bdi dir="ltr">{l.phone ?? ""}</bdi> · {status(l.status)}</p>
            <ActionForm path={`${base}/leads/${l.id}`} method="PATCH" submit={t("mt.save")} fields={[
              { name: "status", label: t("mt.crm.status"), type: "select", options: ["CONTACTED", "QUALIFIED", "PROPOSAL", "WON", "LOST"].map((s) => [s, status(s)]) },
              { name: "lostReason", label: t("mt.crm.lostReason") },
            ]} />
          </>
        )} />
      </Section>
      <Section title={t("mt.crm.add")}>
        <ActionForm path={`${base}/leads`} submit={t("mt.add")} testId="mt-lead-form" fields={[
          { name: "name", label: t("mt.name"), required: true },
          { name: "phone", label: t("mt.phone") },
          { name: "email", label: t("mt.email"), type: "email" },
          { name: "referralSource", label: t("mt.crm.referral") },
        ]} />
      </Section>
    </div>
  );
}