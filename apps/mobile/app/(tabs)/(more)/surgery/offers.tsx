import { useState } from "react";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useVault } from "@/api/features";
import { RequireAuth, useMarketGate } from "@/components/feature";
import { Badge, Button, Card, Chip, Field, Row, Screen, T } from "@/components/ui";
import { formatDay } from "@/lib/format";
import { money, MT, named, useGet, type Coordination, type DocumentShare, type Inquiry, type Package } from "@/modules/surgery/api";
import { Rows, useConfirmedAct } from "@/modules/surgery/ui";

type Tab = "packages" | "requests";

/** Sharing a document with one company: only the patient's own uploaded files, one request at a time, revocable. */
function Documents({ inquiryId }: { inquiryId: string }) {
  const { t } = useTranslation();
  const { run, busy } = useConfirmedAct();
  const shares = useGet<DocumentShare[]>(`${MT}/inquiries/${encodeURIComponent(inquiryId)}/documents`);
  const [open, setOpen] = useState(false);
  const vault = useVault(undefined, open);
  const live = (shares.data ?? []).filter((s) => !s.revokedAt);
  return (
    <>
      {live.map((s) => (
        <Row key={s.id} style={{ justifyContent: "space-between" }}>
          <T variant="small" style={{ flex: 1 }}>{s.title}</T>
          <Button small variant="ghost" testID={`unshare-${s.id}`} title={t("surgery.docs.stop")} disabled={busy} onPress={() => run({ title: t("surgery.docs.stop"), body: s.title }, { path: `${MT}/document-shares/${encodeURIComponent(s.id)}`, method: "DELETE" })} />
        </Row>
      ))}
      {open ? (
        <>
          {(vault.data?.items ?? []).filter((r) => r.hasFile && r.source === "PATIENT").map((r) => (
            <Chip key={r.id} testID={`share-${r.id}`} label={r.title ?? r.fileName ?? r.id} onPress={() => run({ title: t("surgery.docs.share"), body: t("surgery.docs.consent") }, { path: `${MT}/inquiries/${encodeURIComponent(inquiryId)}/documents`, body: { recordId: r.id, consent: true } }, () => setOpen(false))} />
          ))}
          {vault.data && !vault.data.items.some((r) => r.hasFile && r.source === "PATIENT") ? <T variant="small" muted>{t("surgery.docs.none")}</T> : null}
        </>
      ) : <Button small variant="secondary" testID={`share-open-${inquiryId}`} title={t("surgery.docs.share")} onPress={() => setOpen(true)} />}
    </>
  );
}

function Body() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const router = useRouter();
  const { market } = useMarketGate();
  const { run, busy } = useConfirmedAct();
  const [tab, setTab] = useState<Tab>("packages");
  const [country, setCountry] = useState("");
  const packages = useGet<Package[]>(`${MT}/packages?market=${market}`);
  const inquiries = useGet<Inquiry[]>(tab === "requests" ? `${MT}/inquiries` : null);
  const coordinations = useGet<Coordination[]>(tab === "requests" ? `${MT}/coordinations` : null);
  const kinds = (list: string[]) => list.map((k) => t(`surgery.kind.${k}`, { defaultValue: k })).join(lang.startsWith("ar") ? "، " : ", ") || "—";
  return (
    <Screen testID="surgery-offers" style={{ gap: 12 }}>
      <T muted>{t("surgery.offersHint")}</T>
      <Row style={{ flexWrap: "wrap" }}>
        {(["packages", "requests"] as Tab[]).map((x) => <Chip key={x} testID={`tab-${x}`} label={t(`surgery.tab.${x}`)} selected={tab === x} onPress={() => setTab(x)} />)}
        <Chip testID="tab-trips" label={t("medicalTravel.title")} onPress={() => router.push("/medical-travel" as never)} />
      </Row>
      {tab === "packages" ? (
        <>
          <Field testID="source-country" label={t("surgery.country")} value={country} onChangeText={(v) => setCountry(v.toUpperCase())} maxLength={2} autoCapitalize="characters" autoCorrect={false} />
          <Rows q={packages} empty={t("surgery.noPackages")} render={(p) => (
            <Card key={p.id} testID={`package-${p.id}`} style={{ gap: 6 }}>
              <T variant="h2">{lang.startsWith("ar") ? p.titleAr : p.titleEn}</T>
              <T muted>{named(p.agency, lang)}</T>
              <T weight="semibold">{money(p.totalMinor, p.currency, lang)}</T>
              <T variant="small">{t("surgery.validTo", { date: formatDay(p.priceValidTo, lang) })}</T>
              {p.options.map((o) => <T key={`${o.practitioner.id}-${o.facility.id}`} variant="small">{named(o.practitioner, lang)} · {named(o.facility, lang)}</T>)}
              <T variant="small">{t("surgery.included", { list: kinds(p.included) })}</T>
              <T variant="small">{t("surgery.excluded", { list: kinds(p.excluded) })}</T>
              <T variant="small" muted>{t("surgery.cancellation", { terms: p.cancellationTerms })}</T>
              <T variant="small" muted>{t("surgery.refund", { terms: p.refundTerms })}</T>
              <Button testID={`quote-ask-${p.id}`} title={t("surgery.askOffer")} disabled={busy || country.length !== 2}
                onPress={() => run({ title: t("surgery.askOffer"), body: t("surgery.askOfferConfirm", { company: named(p.agency, lang) }) }, { path: `${MT}/inquiries`, body: { agencyIds: [p.agency.id], procedureId: p.procedureId, packageId: p.id, market, sourceCountry: country, language: lang.startsWith("ar") ? "ar" : "en" } }, () => setTab("requests"))} />
            </Card>
          )} />
          <T variant="caption" muted>{t("surgery.disclosure")}</T>
        </>
      ) : (
        <>
          {(coordinations.data ?? []).filter((c) => c.status === "AWAITING_PATIENT").map((c) => (
            <Card key={c.id} testID={`coordination-${c.id}`} style={{ gap: 8 }}>
              <T weight="semibold">{named(c.agency, lang)}</T>
              <T>{t("surgery.coordination", { service: c.service })}</T>
              <Button testID={`agree-${c.id}`} title={t("surgery.agree")} disabled={busy} onPress={() => run({ title: t("surgery.agree"), body: t("surgery.agreeConfirm") }, { path: `${MT}/coordinations/${encodeURIComponent(c.id)}/consent`, body: { agree: true } })} />
              <Button variant="ghost" title={t("surgery.decline")} disabled={busy} onPress={() => run({ title: t("surgery.decline"), body: c.service }, { path: `${MT}/coordinations/${encodeURIComponent(c.id)}/consent`, body: { agree: false } })} />
            </Card>
          ))}
          <Rows q={inquiries} empty={t("surgery.noRequests")} render={(r) => (
            <Card key={r.id} testID={`inquiry-${r.id}`} style={{ gap: 8 }}>
              <Row style={{ justifyContent: "space-between" }}><T weight="semibold" style={{ flex: 1 }}>{named(r.agency, lang)}</T><Badge label={t(`surgery.status.${r.status}`, { defaultValue: r.status })} /></Row>
              {r.quotations.map((o) => (
                <Card key={o.id} style={{ gap: 6 }}>
                  <T variant="h2">{money(o.totalMinor, o.currency, lang)}</T>
                  <T variant="small">{t(`surgery.status.${o.status}`, { defaultValue: o.status })} · {t("surgery.validTo", { date: formatDay(o.validUntil, lang) })}</T>
                  <T variant="small" muted>{t("surgery.cancellation", { terms: o.cancellationTerms })}</T>
                  {o.status === "ISSUED" ? (
                    <>
                      <Button testID={`accept-${o.id}`} title={t("surgery.accept")} disabled={busy} onPress={() => run({ title: t("surgery.accept"), body: t("surgery.acceptConfirm") }, { path: `${MT}/quotations/${encodeURIComponent(o.id)}/accept` })} />
                      <Button testID={`reject-${o.id}`} variant="ghost" title={t("surgery.decline")} disabled={busy} onPress={() => run({ title: t("surgery.decline"), body: t("surgery.declineConfirm") }, { path: `${MT}/quotations/${encodeURIComponent(o.id)}/reject` })} />
                    </>
                  ) : null}
                </Card>
              ))}
              {r.status !== "CANCELLED" ? <Documents inquiryId={r.id} /> : null}
              {r.status === "OPEN" || r.status === "QUOTED" ? <Button small variant="ghost" testID={`cancel-${r.id}`} title={t("surgery.withdraw")} disabled={busy} onPress={() => run({ title: t("surgery.withdraw"), body: named(r.agency, lang) }, { path: `${MT}/inquiries/${encodeURIComponent(r.id)}/cancel` })} /> : null}
            </Card>
          )} />
          <T variant="caption" muted>{t("surgery.acceptNote")}</T>
        </>
      )}
    </Screen>
  );
}
export default function SurgeryOffers() { return <RequireAuth><Body /></RequireAuth>; }
