import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/kit";
import { FeatureGate } from "@/hooks/useFeature";
import { useGet } from "@/api/medicalTravel";
import { ActionButton, ActionForm, ErrorLine, Rows, Section, useArabic, when } from "@/pages/medical-travel/shared";
import { ID, IDENTITY_FLAG, useLabel, useWho, type Queue } from "./identity";

function Body() {
  const { t } = useTranslation();
  const label = useLabel();
  const who = useWho();
  const ar = useArabic();
  const q = useGet<Queue>(`${ID}/ops/queue`);
  const unmapped = useGet<{ memberships: Array<{ source: string; accountSub: string; localRef: string; role: string }> }>(`${ID}/ops/unmapped-memberships`);
  const [org, setOrg] = useState("");
  const [token, setToken] = useState("");
  if (q.error) return <ErrorLine error={q.error} />;
  if (!q.data) return null;
  const rows = <T extends { id: string }>(data: T[]) => ({ data, isLoading: false, error: null });
  const reason = { name: "reason", label: t("idn.reason"), required: true };
  const orgPath = `${ID}/ops/organizations/${encodeURIComponent(org)}`;
  return (
    <div className="mx-auto max-w-4xl space-y-4" data-testid="identity-ops">
      <PageHeader title={t("idn.opsTitle")} hint={t("idn.opsHint")} icon={<ShieldCheck />} />
      <Section title={t("idn.relationships")} id="idn-q-relationships">
        <Rows query={rows(q.data.relationships)} empty={t("idn.none")} render={(r) => (
          <>
            <p className="font-medium">{label("type", r.type)}: {who(r.sourceKind, r.sourceId, r.source)} · {who(r.targetKind, r.targetId, r.target)}</p>
            <p className="text-muted-foreground">{t("idn.evidence")}: {r.evidenceRef ?? "—"} · <code dir="ltr">{r.id}</code></p>
            <div className="flex gap-2">
              <ActionButton variant="default" path={`${ID}/relationships/${r.id}/decision`} body={{ decision: "APPROVE", version: r.version }}>{t("idn.accept")}</ActionButton>
              <ActionButton path={`${ID}/relationships/${r.id}/decision`} body={{ decision: "REJECT", version: r.version }}>{t("idn.reject")}</ActionButton>
            </div>
          </>
        )} />
      </Section>
      <Section title={t("idn.credentials")} id="idn-q-credentials">
        <Rows query={rows(q.data.credentials)} empty={t("idn.none")} render={(c) => (
          <>
            <p className="font-medium">{label("credential", c.type)} · {c.issuer} · {c.number} · {who(c.subjectKind, c.subjectId, c.subject)}</p>
            <ActionForm path={`${ID}/credentials/${c.id}/status`} extra={{ version: c.version }} submit={t("idn.apply")} fields={[
              { name: "status", label: t("idn.newStatus"), type: "select", required: true, options: [["VERIFIED", label("status", "VERIFIED")], ["REJECTED", label("status", "REJECTED")]] },
              { name: "verificationMethod", label: t("idn.method") }, { name: "verificationSource", label: t("idn.source") }, reason,
            ]} />
          </>
        )} />
      </Section>
      <Section title={t("idn.claimsTab")} id="idn-q-claims">
        <Rows query={rows(q.data.claims)} empty={t("idn.none")} render={(c) => (
          <>
            <p className="font-medium">{who("PRACTITIONER", c.practitionerId, c.practitioner)} · {t("idn.evidence")}: {c.evidenceRef}</p>
            {c.facilityId && <p className="text-muted-foreground">{c.confirmedAt ? `${t("idn.confirmedAt")} ${when(c.confirmedAt, ar)}` : t("idn.waitingFacility")}</p>}
            <ActionForm path={`${ID}/claims/${c.id}/decision`} submit={t("idn.apply")} fields={[{ name: "decision", label: t("idn.decision"), type: "select", required: true, options: [["APPROVE", t("idn.accept")], ["REJECT", t("idn.reject")]] }, reason]} />
          </>
        )} />
        <details>
          <summary className="cursor-pointer text-primary">{t("idn.issueClaim")}</summary>
          <div className="space-y-2 pt-2">
            <ActionForm path={`${ID}/claims`} submit={t("idn.issueClaim")} onDone={(r) => setToken(String(r.token ?? ""))} fields={[
              { name: "practitionerId", label: t("idn.practitionerId"), required: true }, { name: "intendedSub", label: t("idn.intendedAccount") },
              { name: "intendedPhone", label: t("idn.intendedPhone") }, { name: "facilityId", label: t("idn.confirmingFacility") },
            ]} />
            {token && <p role="status" className="break-all text-sm">{t("idn.claimLinkOnce")}: <code dir="ltr">{`${window.location.origin}/identity?claim=${token}`}</code></p>}
          </div>
        </details>
      </Section>
      <Section title={t("idn.disputes")} id="idn-q-disputes">
        <Rows query={rows(q.data.disputes)} empty={t("idn.none")} render={(d) => (
          <>
            <p className="font-medium">{who("PRACTITIONER", d.practitionerId, d.practitioner)} · {t("idn.evidence")}: {d.evidenceRef}</p>
            <ActionForm path={`${ID}/account-disputes/${d.id}/decision`} extra={{ version: d.version }} submit={t("idn.apply")} fields={[{ name: "decision", label: t("idn.decision"), type: "select", required: true, options: [["UPHOLD", t("idn.uphold")], ["DISMISS", t("idn.dismiss")]] }, reason]} />
          </>
        )} />
      </Section>
      <Section title={t("idn.reviewItems")} id="idn-q-review">
        <Rows query={rows(q.data.reviewItems)} empty={t("idn.none")} render={(i) => (
          <>
            <p className="font-medium">{label("review", i.kind)}: <code dir="ltr">{i.refId}</code></p>
            <ActionForm path={`${ID}/ops/review-items/${i.id}/resolve`} submit={t("idn.resolve")} fields={[{ name: "reason", label: t("idn.whatWasDone"), required: true }]} />
          </>
        )} />
      </Section>
      <Section title={t("idn.orgActions")} id="idn-q-org">
        <label className="block text-sm font-medium">{t("idn.organizationId")}
          <input className="mt-1 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm" dir="auto" value={org} onChange={(e) => setOrg(e.target.value.trim())} />
        </label>
        {org && (
          <div className="space-y-4">
            <ActionForm path={`${orgPath}/transfer`} submit={t("idn.transfer")} fields={[{ name: "relationshipId", label: t("idn.newOwnerRequest"), required: true }, { name: "version", label: t("idn.version"), type: "number", required: true }, reason]} />
            <ActionForm path={`${orgPath}/carry-over`} submit={t("idn.carryOver")} fields={[reason]} />
            <ActionForm path={`${orgPath}/close`} submit={t("idn.closeOrg")} fields={[reason]} />
          </div>
        )}
      </Section>
      <Section title={t("idn.maintenance")}>
        <ActionButton path={`${ID}/ops/reminders`}>{t("idn.runReminders")}</ActionButton>
        <h3 className="text-sm font-semibold">{t("idn.unmapped")}</h3>
        {!unmapped.data?.memberships.length ? <p className="text-sm text-muted-foreground">{t("idn.none")}</p> : (
          <ul className="space-y-1 text-sm">{unmapped.data.memberships.map((m) => <li key={`${m.source}-${m.accountSub}-${m.localRef}`} dir="ltr">{m.source} · {m.accountSub} · {m.localRef} · {m.role}</li>)}</ul>
        )}
      </Section>
    </div>
  );
}

export default function IdentityOpsPage() {
  return <FeatureGate flag={IDENTITY_FLAG}><Body /></FeatureGate>;
}
