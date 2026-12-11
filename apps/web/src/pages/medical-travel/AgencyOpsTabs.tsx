import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useGet } from "@/api/medicalTravel";
import { AgencyCoordination } from "./partner";
import { CoveragePanel, SupplierSignals, SupplierUnavailable } from "./extras";
import { ActionButton, ActionForm, Rows, Section, money, useArabic, useStatus, when } from "./shared";

interface Supplier { id: string; name: string; kind: string; active: boolean; contracts: Array<{ id: string; version: number; status: string }> }
interface Trip { id: string; reference: string; travellerName: string; status: string }
interface Fleet { vehicles: Array<{ id: string; plate: string; category: string; capacity: number; status: string }>; drivers: Array<{ id: string; name: string; phone: string }> }
interface TripDetail extends Trip {
  clinical: { medicallyReady: boolean } | null;
  items: Array<{ id: string; kind: string; title: string; status: string; startsAt: string; atRisk: boolean }>;
  accommodation: Array<{ id: string; roomCategory: string; status: string; checkIn: string; checkOut: string; bookingRef: string | null }>;
  dispatch: Array<{ id: string; kind: string; pickup: string; dropoff: string; startsAt: string; status: string }>;
  expensesMinor?: number;
}
const ITEM_KINDS = ["ARRIVAL", "AIRPORT_RECEPTION", "ACCOMMODATION", "CONSULTATION", "DIAGNOSTICS", "ADMISSION", "PROCEDURE", "RECOVERY", "FOLLOW_UP", "RETURN_TRANSFER", "DEPARTURE", "TRANSFER", "OTHER"];

export function SuppliersTab({ base }: { base: string }) {
  const { t } = useTranslation();
  const status = useStatus();
  const suppliers = useGet<Supplier[]>(`${base}/suppliers`);
  return (
    <div className="space-y-4">
      <Section title={t("mt.tab.suppliers")}>
        <p className="text-xs text-muted-foreground">{t("mt.suppliers.private")}</p>
        <Rows query={suppliers} empty={t("mt.empty")} render={(s) => (
          <>
            <p><bdi className="font-medium">{s.name}</bdi> · {t(`mt.supplierKind.${s.kind}`)}{s.contracts[0] ? ` · v${s.contracts[0].version} ${status(s.contracts[0].status)}` : ` · ${t("mt.suppliers.noContract")}`}</p>
            <ActionForm path={`${base}/suppliers/${s.id}/contracts`} submit={t("mt.suppliers.addContract")} fields={[
              { name: "serviceScope", label: t("mt.suppliers.scope"), required: true },
              { name: "validFrom", label: t("mt.validFrom"), type: "date", required: true },
              { name: "validTo", label: t("mt.validTo"), type: "date" },
              { name: "paymentTerms", label: t("mt.suppliers.payment") },
            ]} />
            <SupplierUnavailable base={base} supplierId={s.id} />
          </>
        )} />
      </Section>
      <SupplierSignals base={base} />
      <Section title={t("mt.suppliers.add")}>
        <ActionForm path={`${base}/suppliers`} submit={t("mt.add")} fields={[
          { name: "kind", label: t("mt.suppliers.kind"), type: "select", required: true, options: ["HOTEL", "TRANSPORT", "INTERPRETER", "RECOVERY", "OTHER"].map((k) => [k, t(`mt.supplierKind.${k}`)]) },
          { name: "name", label: t("mt.name"), required: true },
          { name: "city", label: t("mt.suppliers.city") },
          { name: "contact", label: t("mt.phone") },
        ]} />
      </Section>
    </div>
  );
}

export function TripsTab({ base, currency = "EGP" }: { base: string; currency?: string }) {
  const { t } = useTranslation();
  const status = useStatus();
  const trips = useGet<Trip[]>(`${base}/trips`);
  const workspace = useGet<{ today: Array<{ id: string; title: string; startsAt: string }>; atRisk: Array<{ id: string; title: string }>; followUps: Array<{ id: string; note: string }>; openInquiries: number }>(`${base}/workspace`);
  const [open, setOpen] = useState("");
  const ar = useArabic();
  return (
    <div className="space-y-4">
      {workspace.data && (
        <Section title={t("mt.trips.today")} id="mt-today">
          <p className="text-sm">{t("mt.trips.openRequests")}: {workspace.data.openInquiries}</p>
          <ul className="text-sm">{workspace.data.today.map((i) => <li key={i.id}>{when(i.startsAt, ar)} · <bdi>{i.title}</bdi></li>)}</ul>
          {workspace.data.atRisk.length > 0 && <p className="text-sm font-medium text-warning">{t("mt.atRisk")}: {workspace.data.atRisk.map((i) => i.title).join("، ")}</p>}
          <ul className="text-sm">{workspace.data.followUps.map((f) => <li key={f.id} className="flex items-center gap-2"><bdi>{f.note}</bdi><ActionButton path={`${base}/activities/${f.id}/done`}>{t("mt.done")}</ActionButton></li>)}</ul>
        </Section>
      )}
      <CoveragePanel base={base} />
      <Section title={t("mt.tab.trips")}>
        <Rows query={trips} empty={t("mt.empty")} render={(r) => (
          <>
            <button type="button" className="text-start font-medium underline-offset-4 hover:underline" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? "" : r.id)} data-testid="mt-trip">
              <bdi>{r.reference} · {r.travellerName}</bdi> · {status(r.status)}
            </button>
            {open === r.id && <TripPanel base={base} id={r.id} currency={currency} />}
          </>
        )} />
        <ActionForm path={`${base}/trips`} submit={t("mt.trips.open")} fields={[{ name: "travellerName", label: t("mt.trips.traveller"), required: true }, { name: "companions", label: t("mt.trips.companions"), type: "number" }]} />
      </Section>
    </div>
  );
}

function TripPanel({ base, id, currency }: { base: string; id: string; currency: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const trip = useGet<TripDetail>(`${base}/trips/${id}`);
  const suppliers = useGet<Supplier[]>(`${base}/suppliers`);
  const fleet = useGet<Fleet>(`${base}/fleet`);
  const d = trip.data;
  if (!d) return null;
  const of = (kind: string): Array<[string, string]> => (suppliers.data ?? []).filter((s) => s.kind === kind).map((s) => [s.id, s.name]);
  return (
    <div className="space-y-4 rounded-xl border p-3">
      {d.clinical && <p className="text-sm">{d.clinical.medicallyReady ? t("mt.trips.cleared") : t("mt.trips.notCleared")}</p>}
      {d.expensesMinor !== undefined && <p className="text-sm">{t("mt.trips.expenses")}: {money(d.expensesMinor, currency, ar)}</p>}
      <AgencyCoordination base={base} tripId={id} />
      <div className="space-y-2">
        <h3 className="font-semibold">{t("mt.trips.itinerary")}</h3>
        <ol className="space-y-1">
          {d.items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2">
              <span>{when(i.startsAt, ar)} · <bdi>{i.title}</bdi> · {status(i.status)}{i.atRisk ? ` · ${t("mt.atRisk")}` : ""}</span>
              {i.status !== "DONE" && <ActionButton method="PATCH" path={`${base}/items/${i.id}`} body={{ status: "DELAYED", reason: t("mt.trips.reportedDelay") }}>{t("mt.trips.delay")}</ActionButton>}
              {i.status !== "DONE" && <ActionButton method="PATCH" path={`${base}/items/${i.id}`} body={{ status: "DONE" }}>{t("mt.done")}</ActionButton>}
            </li>
          ))}
        </ol>
        <ActionForm path={`${base}/trips/${id}/items`} submit={t("mt.add")} fields={[
          { name: "kind", label: t("mt.trips.kind"), type: "select", required: true, options: ITEM_KINDS.map((k) => [k, t(`mt.item.${k}`)]) },
          { name: "title", label: t("mt.trips.what"), required: true },
          { name: "responsibleKind", label: t("mt.responsible"), type: "select", required: true, options: ["AGENCY", "SUPPLIER", "FACILITY", "PRACTITIONER"].map((k) => [k, t(`mt.party.${k}`)]) },
          { name: "startsAt", label: t("mt.trips.starts"), type: "datetime", required: true },
          { name: "location", label: t("mt.trips.location") },
                  ]} />
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">{t("mt.trips.stays")}</h3>
        <ul>{d.accommodation.map((s) => (
          <li key={s.id} className="space-y-1">
            <span>{s.roomCategory} · {when(s.checkIn, ar)} – {when(s.checkOut, ar)} · {status(s.status)} {s.bookingRef ?? ""}</span>
            {s.status === "REQUESTED" && <ActionForm method="PATCH" path={`${base}/accommodation/${s.id}`} extra={{ status: "CONFIRMED" }} submit={t("mt.confirm")} fields={[{ name: "bookingRef", label: t("mt.trips.bookingRef"), required: true }]} />}
          </li>
        ))}</ul>
        <ActionForm path={`${base}/trips/${id}/accommodation`} submit={t("mt.trips.requestStay")} fields={[
          { name: "supplierId", label: t("mt.trips.hotel"), type: "select", required: true, options: of("HOTEL") },
          { name: "roomCategory", label: t("mt.trips.room"), required: true },
          { name: "checkIn", label: t("mt.trips.checkIn"), type: "date", required: true },
          { name: "checkOut", label: t("mt.trips.checkOut"), type: "date", required: true },
        ]} />
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">{t("mt.trips.transfers")}</h3>
        <ul>{d.dispatch.map((x) => <li key={x.id}>{when(x.startsAt, ar)} · <bdi>{x.pickup} → {x.dropoff}</bdi> · {status(x.status)}</li>)}</ul>
        <ActionForm path={`${base}/trips/${id}/dispatch`} submit={t("mt.trips.assign")} fields={[
          { name: "kind", label: t("mt.trips.kind"), type: "select", required: true, options: ["AIRPORT_PICKUP", "AIRPORT_DROPOFF", "HOSPITAL_TRANSFER", "HOTEL_TRANSFER", "OTHER"].map((k) => [k, t(`mt.transfer.${k}`)]) },
          { name: "pickup", label: t("mt.trips.pickup"), required: true },
          { name: "dropoff", label: t("mt.trips.dropoff"), required: true },
          { name: "startsAt", label: t("mt.trips.starts"), type: "datetime", required: true },
          { name: "endsAt", label: t("mt.trips.ends"), type: "datetime", required: true },
          { name: "flightRef", label: t("mt.trips.flight") },
          { name: "vehicleId", label: t("mt.fleet.vehicle"), type: "select", options: (fleet.data?.vehicles ?? []).map((v) => [v.id, v.plate]) },
          { name: "driverId", label: t("mt.fleet.driver"), type: "select", options: (fleet.data?.drivers ?? []).map((v) => [v.id, v.name]) },
          { name: "supplierId", label: t("mt.trips.supplier"), type: "select", options: of("TRANSPORT") },
        ]} />
      </div>
    </div>
  );
}

export function FleetTab({ base }: { base: string }) {
  const { t } = useTranslation();
  const status = useStatus();
  const fleet = useGet<Fleet>(`${base}/fleet`);
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{t("mt.fleet.note")}</p>
      <Section title={t("mt.fleet.vehicles")}>
        <Rows query={{ ...fleet, data: fleet.data?.vehicles }} empty={t("mt.empty")} render={(v) => <p><bdi className="font-medium">{v.plate}</bdi> · {v.category} · {v.capacity} · {status(v.status)}</p>} />
        <ActionForm path={`${base}/vehicles`} submit={t("mt.add")} fields={[
          { name: "plate", label: t("mt.fleet.plate"), required: true },
          { name: "category", label: t("mt.fleet.category"), required: true },
          { name: "capacity", label: t("mt.fleet.capacity"), type: "number", required: true },
          { name: "documentsValidTo", label: t("mt.fleet.documents"), type: "date" },
          { name: "maintenanceDueAt", label: t("mt.fleet.maintenance"), type: "date" },
        ]} />
      </Section>
      <Section title={t("mt.fleet.drivers")}>
        <Rows query={{ ...fleet, data: fleet.data?.drivers }} empty={t("mt.empty")} render={(v) => <p><bdi className="font-medium">{v.name}</bdi> · <bdi dir="ltr">{v.phone}</bdi></p>} />
        <ActionForm path={`${base}/drivers`} submit={t("mt.add")} fields={[
          { name: "name", label: t("mt.name"), required: true },
          { name: "phone", label: t("mt.phone") },
          { name: "licenceValidTo", label: t("mt.fleet.licence"), type: "date" },
          { name: "sub", label: t("mt.agency.accountId") },
        ]} />
      </Section>
    </div>
  );
}

export function DriverTab({ base }: { base: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const tasks = useGet<Array<{ id: string; pickup: string; dropoff: string; startsAt: string; status: string; traveller: string; flightRef: string; passengers: number }>>(`${base}/my-tasks`);
  return (
    <Section title={t("mt.tab.driver")} id="mt-driver">
      <Rows query={tasks} empty={t("mt.empty")} render={(x) => (
        <>
          <p><bdi className="font-medium">{x.traveller}</bdi> · {x.passengers} · {x.flightRef}</p>
          <p>{when(x.startsAt, ar)} · <bdi>{x.pickup} → {x.dropoff}</bdi> · {status(x.status)}</p>
          {x.status !== "COMPLETED" && (
            <div className="flex flex-wrap gap-2">
              {["EN_ROUTE", "ON_BOARD", "COMPLETED"].map((s) => <ActionButton key={s} path={`${base}/my-tasks/${x.id}`} body={{ status: s }}>{status(s)}</ActionButton>)}
            </div>
          )}
        </>
      )} />
    </Section>
  );
}
