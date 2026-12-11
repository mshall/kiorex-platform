import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Building2 } from "lucide-react";
import { useLegalHome } from "@/api/professional";
import { PageHeader, StatusChip } from "@/components/kit";
import { formatDate } from "@/lib/format";
import { Gate, Loaded, Nothing, Section, Totals, useNamed } from "./shared";

type Row = { key: string; main: ReactNode; sub?: Array<string | null | undefined>; status?: string };

function Body({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const named = useNamed();
  const q = useLegalHome(id);
  const date = (v: string | null) => (v ? formatDate(v, i18n.language) : null);
  const list = (title: string, testId: string, rows: Row[] | null) => (
    <Section title={title} testId={testId}>
      {rows === null ? <p className="text-sm text-muted-foreground">{t("pro.org.hidden")}</p> : rows.length === 0 ? <Nothing /> : (
        <ul className="divide-y divide-border text-sm">
          {rows.map((r) => (
            <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0 break-words"><span className="font-medium">{r.main}</span><span className="block text-muted-foreground">{r.sub?.filter(Boolean).join(" · ")}</span></span>
              {r.status && <StatusChip tone={["ACTIVE", "VERIFIED"].includes(r.status) ? "success" : "warning"}>{t(`pro.status.${r.status}`, r.status)}</StatusChip>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
  return (
    <Loaded q={q}>
      {(o) => (
        <div className="space-y-4">
          <Section title={named(o.organization.legalName, o.organization.legalNameAr)} testId="pro-legal">
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <StatusChip tone={o.organization.status === "VERIFIED" ? "success" : "warning"}>{t(`pro.status.${o.organization.status}`, o.organization.status)}</StatusChip>
              <span dir="ltr">{o.organization.registrationAuthority} {o.organization.registrationNumber}</span>
            </p>
          </Section>
          {list(t("pro.org.exceptions"), "pro-legal-exceptions", o.exceptions.map((x, i) => ({ key: `${x.kind}${i}`, main: t(`pro.relationship.${x.ref}`, x.ref), sub: [date(x.at)], status: x.status })))}
          {list(t("pro.org.facilities"), "pro-legal-facilities", [
            ...o.facilities.map((f) => ({ key: f.id, main: <Link className="text-primary underline" to={`/pro/organizations/${encodeURIComponent(f.id)}`}>{named(f.nameEn, f.nameAr)}</Link>, status: f.status })),
            ...o.branches.map((b) => ({ key: b.id, main: named(b.nameEn, b.nameAr), sub: [t("pro.org.branches")], status: b.status })),
          ])}
          {list(t("pro.org.products"), "pro-legal-products", [
            ...o.subscriptions.map((s) => ({ key: `s${s.product}`, main: s.product, sub: [t("pro.relationship.SUBSCRIBES_TO"), date(s.validTo)], status: s.status })),
            ...o.products.filter((p) => !o.subscriptions.some((s) => s.product === p)).map((p) => ({ key: p, main: p })),
          ])}
          {list(t("pro.org.members"), "pro-legal-members", o.members && o.members.map((m) => ({ key: m.relationshipId, main: m.nameEn || m.nameAr ? named(m.nameEn, m.nameAr) : <bdi>{m.account}</bdi>, sub: [t(`pro.relationship.${m.role}`, m.role), m.permissions.join(", ")], status: m.status })))}
          {list(t("pro.org.people"), "pro-legal-affiliations", o.affiliations.map((a) => ({ key: `${a.practitionerId}${a.facilityId}`, main: named(a.nameEn, a.nameAr), status: a.status })))}
          {list(t("pro.org.partners"), "pro-legal-partners", o.partners.map((p) => ({ key: `${p.type}${p.id}`, main: p.nameEn || p.nameAr ? named(p.nameEn, p.nameAr) : p.id, sub: [t(`pro.relationship.${p.type}`, p.type)], status: p.status })))}
          {list(t("pro.org.contracts"), "pro-legal-contracts", o.contracts && o.contracts.map((c, i) => ({ key: `${c.reference}${i}`, main: <bdi>{c.reference}</bdi>, sub: [t(`pro.relationship.${c.kind}`, c.kind), date(c.validTo)], status: c.status })))}
          {list(t("pro.org.credentials"), "pro-legal-credentials", o.credentials.map((c, i) => ({ key: `${c.type}${i}`, main: c.type, sub: [c.issuer, date(c.expiresAt)], status: c.status })))}
          {list(t("pro.org.registrations"), "pro-legal-registrations", o.legalRegistrations.map((r) => ({ key: `${r.authority}${r.value}`, main: <bdi>{r.value}</bdi>, sub: [r.authority, r.scheme], status: r.status })))}
          {list(t("pro.org.integrations"), "pro-legal-integrations", o.integrations.map((x, i) => ({ key: `${x.product}${i}`, main: x.product, sub: [x.kind, date(x.lastSyncAt)], status: x.status })))}
          <Section title={t("pro.org.money")} testId="pro-legal-finance">
            {o.consolidated === null ? <p className="text-sm text-muted-foreground">{t("pro.org.hidden")}</p> : <><p className="text-sm text-muted-foreground">{t("pro.org.consolidated")}</p><Totals totals={o.consolidated} />
              {o.consolidatedMembers?.filter((m) => m.totals.length).map((m) => (
                <div key={m.id} className="mt-3 border-t border-border pt-2" data-testid={`pro-legal-member-${m.id}`}>
                  <p className="text-sm font-medium">{named(m.nameEn, m.nameAr)}</p>
                  <Totals totals={m.totals} />
                </div>
              ))}
              <p className="mt-2 text-sm text-muted-foreground">{o.consolidatedSources?.length ? t("pro.org.sources", { list: o.consolidatedSources.map((s) => t(`pro.org.source.${s}`, s)).join(i18n.language.startsWith("ar") ? "، " : ", ") }) : t("pro.org.noSources")}</p></>}
          </Section>
        </div>
      )}
    </Loaded>
  );
}

export default function ProLegalPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  return (
    <Gate>
      <div className="mx-auto max-w-3xl space-y-4">
        <PageHeader title={t("pro.org.title")} hint={t("pro.org.legalHint")} icon={<Building2 />} />
        <Body id={id} />
      </div>
    </Gate>
  );
}
