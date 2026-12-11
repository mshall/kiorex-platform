import { useTranslation } from "react-i18next";
import { MT, SC, useGet, type Named, type Procedure } from "@/api/medicalTravel";
import { Affiliations } from "./extras";
import { ActionButton, ActionForm, Rows, Section, currencyOf, nameOf, useArabic, useStatus, when } from "./shared";

/** Hospital side of the marketplace: booking requests, indicative offers and agency agreements for one facility the person is scoped to. */
export function FacilityPanel({ facilityId, market = "EG" }: { facilityId: string; market?: string }) {
  const { t } = useTranslation();
  const ar = useArabic();
  const status = useStatus();
  const base = `${SC}/facilities/${encodeURIComponent(facilityId)}`;
  const bookings = useGet<Array<{ id: string; status: string; createdAt: string; practitioner: Named; procedureId: string }>>(facilityId ? `${base}/bookings` : null);
  const agreements = useGet<Array<{ id: string; status: string; agency: Named | null; coversPractitionerServices: boolean; validFrom: string; validTo: string | null; procedureIds: string[] }>>(facilityId ? `${MT}/facilities/${encodeURIComponent(facilityId)}/agreements` : null);
  const surgeons = useGet<Named[]>(`${SC}/surgeons?market=${market}`);
  const procedures = useGet<Procedure[]>(`/api/v1/surgical-care/procedures?market=${market}`);
  const pair = (path: string, decision: string, label: string) => <ActionButton path={path} body={{ decision }} testId={`mt-${decision}`}>{label}</ActionButton>;

  return (
    <div className="space-y-4" data-testid="mt-facility">
      <Section title={t("mt.facility.bookings")}>
        <Rows query={bookings} empty={t("mt.empty")} render={(b) => (
          <>
            <p><bdi className="font-medium">{nameOf(b.practitioner, ar)}</bdi> · {nameOf(procedures.data?.find((p) => p.procedureId === b.procedureId), ar) || b.procedureId} · {status(b.status)} · {when(b.createdAt, ar)}</p>
            {b.status === "REQUESTED" && <div className="flex gap-2">{pair(`${base}/bookings/${b.id}/decision`, "ACCEPTED", t("mt.confirm"))}{pair(`${base}/bookings/${b.id}/decision`, "DECLINED", t("mt.decline"))}</div>}
          </>
        )} />
      </Section>
      <Section title={t("mt.facility.agreements")}>
        <Rows query={agreements} empty={t("mt.empty")} render={(a) => (
          <>
            <p><bdi className="font-medium">{nameOf(a.agency, ar)}</bdi> · {status(a.status)} · {when(a.validFrom, ar)}{a.validTo ? ` – ${when(a.validTo, ar)}` : ""}</p>
            <p className="text-muted-foreground">{a.coversPractitionerServices ? t("mt.facility.covers") : t("mt.facility.notCovers")} · {a.procedureIds.join(", ") || t("mt.market.allProcedures")}</p>
            {a.status === "PROPOSED" && <div className="flex gap-2">{pair(`${MT}/facilities/${facilityId}/agreements/${a.id}/decision`, "ACTIVE", t("mt.accept"))}{pair(`${MT}/facilities/${facilityId}/agreements/${a.id}/decision`, "REJECTED", t("mt.reject"))}</div>}
          </>
        )} />
      </Section>
      <Affiliations facilityId={facilityId} />
      <Section title={t("mt.facility.offer")}>
        <ActionForm path={`${base}/offers`} method="PUT" submit={t("mt.save")} extra={{ market, currency: currencyOf(market) }} fields={[
          { name: "practitionerId", label: t("mt.surgeon"), type: "select", required: true, options: (surgeons.data ?? []).map((s) => [s.id, nameOf(s, ar)]) },
          { name: "procedureId", label: t("mt.procedure"), type: "select", required: true, options: (procedures.data ?? []).map((p) => [p.procedureId, nameOf(p, ar)]) },
          { name: "priceFromMinor", label: t("mt.priceFrom"), type: "money" },
          { name: "priceToMinor", label: t("mt.priceTo"), type: "money" },
          { name: "priceValidTo", label: t("mt.market.validTo"), type: "date" },
        ]} />
        <p className="text-xs text-muted-foreground">{t("mt.discovery.notConfirmed")}</p>
      </Section>
    </div>
  );
}
