import { useState, type FormEvent } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { IdCard } from "lucide-react";
import { PageHeader, FormField, StatusChip } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { FeatureGate } from "@/hooks/useFeature";
import { useGet, useSend } from "@/api/medicalTravel";
import { ActionButton, ActionForm, ErrorLine, Rows, Section, Tabs, useArabic, when } from "@/pages/medical-travel/shared";
import { CREDENTIAL_TYPES, ID, IDENTITY_FLAG, KINDS, TYPES, tone, useLabel, useWho, type Claim, type Contexts, type Credential, type Mine, type Notice, type Relationship } from "./identity";

const control = "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";

function RelationshipRow({ r }: { r: Relationship }) {
  const { t } = useTranslation();
  const label = useLabel();
  const who = useWho();
  const ar = useArabic();
  const open = r.status === "ACTIVE" || r.status === "SUSPENDED";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{label("type", r.type)}: {who(r.sourceKind, r.sourceId, r.source)} · {who(r.targetKind, r.targetId, r.target)}</p>
        <StatusChip tone={tone(r.effectiveStatus)}>{label("status", r.effectiveStatus)}</StatusChip>
      </div>
      <p className="text-muted-foreground">{r.permissions.map((p) => label("permission", p)).join("، ") || t("idn.noPermissions")}{r.validTo ? ` · ${t("idn.until")} ${when(r.validTo, ar)}` : ""}</p>
      {r.mayDecide && (
        <div className="flex gap-2">
          <ActionButton variant="default" path={`${ID}/relationships/${r.id}/decision`} body={{ decision: "APPROVE", version: r.version }}>{t("idn.accept")}</ActionButton>
          <ActionButton path={`${ID}/relationships/${r.id}/decision`} body={{ decision: "REJECT", version: r.version }}>{t("idn.reject")}</ActionButton>
        </div>
      )}
      {open && (
        <details>
          <summary className="cursor-pointer text-primary">{t("idn.change")}</summary>
          <div className="pt-2">
            <ActionForm path={`${ID}/relationships/${r.id}/status`} extra={{ version: r.version }} submit={t("idn.apply")} fields={[
              { name: "status", label: t("idn.newStatus"), type: "select", required: true, options: (r.status === "ACTIVE" ? ["SUSPENDED", "TERMINATED", "REVOKED"] : ["ACTIVE", "TERMINATED", "REVOKED"]).map((s) => [s, label("status", s)]) },
              { name: "reason", label: t("idn.reason"), required: true },
            ]} />
          </div>
        </details>
      )}
    </>
  );
}

function RequestForm({ accountSub }: { accountSub: string }) {
  const { t } = useTranslation();
  const label = useLabel();
  const send = useSend();
  const [type, setType] = useState<keyof typeof TYPES>("MEMBER_OF");
  const rule = TYPES[type];
  const [v, setV] = useState<Record<string, string>>({});
  const [perms, setPerms] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const field = (k: string) => ({ className: control, dir: "auto" as const, value: v[k] ?? "", onChange: (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value })) });
  const sourceKind = v.sourceKind && (rule.source as readonly string[]).includes(v.sourceKind) ? v.sourceKind : rule.source[0];
  const targetKind = v.targetKind && (rule.target as readonly string[]).includes(v.targetKind) ? v.targetKind : rule.target[0];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = { type, source: { kind: sourceKind, id: (v.sourceId ?? "").trim() || accountSub }, target: { kind: targetKind, id: (v.targetId ?? "").trim() }, permissions: perms.filter((p) => (rule.permissions as readonly string[]).includes(p)) };
    for (const k of ["evidenceRef", "agreementRef", "branchId"]) if (v[k]) body[k] = v[k];
    if (v.validTo) body.validTo = new Date(v.validTo).toISOString();
    if (all) body.allBranches = true;
    send.mutate({ path: `${ID}/relationships`, body }, { onSuccess: () => { setV({}); setPerms([]); } });
  };
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" data-testid="idn-request">
      <FormField label={t("idn.relationshipType")} required><select className={control} value={type} onChange={(e) => { setType(e.target.value as keyof typeof TYPES); setPerms([]); }}>{Object.keys(TYPES).map((k) => <option key={k} value={k}>{label("type", k)}</option>)}</select></FormField>
      <div />
      <FormField label={t("idn.fromKind")}><select {...field("sourceKind")} value={sourceKind}>{rule.source.map((k) => <option key={k} value={k}>{label("kind", k)}</option>)}</select></FormField>
      <FormField label={t("idn.fromId")} hint={t("idn.fromIdHint")}><input {...field("sourceId")} /></FormField>
      <FormField label={t("idn.toKind")}><select {...field("targetKind")} value={targetKind}>{rule.target.map((k) => <option key={k} value={k}>{label("kind", k)}</option>)}</select></FormField>
      <FormField label={t("idn.toId")} required><input {...field("targetId")} required /></FormField>
      {rule.permissions.length > 0 && (
        <fieldset className="space-y-2 sm:col-span-2"><legend className="text-sm font-medium">{t("idn.permissions")}</legend>
          <div className="flex flex-wrap gap-3">{rule.permissions.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={perms.includes(p)} onChange={(e) => setPerms((s) => (e.target.checked ? [...s, p] : s.filter((x) => x !== p)))} />{label("permission", p)}</label>
          ))}</div>
        </fieldset>
      )}
      {rule.evidence && <FormField label={t("idn.evidence")} required><input {...field("evidenceRef")} required /></FormField>}
      {rule.agreement && <FormField label={t("idn.agreement")} required><input {...field("agreementRef")} required /></FormField>}
      <FormField label={t("idn.endDate")} required={rule.expiry}><input {...field("validTo")} type="date" required={rule.expiry} /></FormField>
      {targetKind === "ORGANIZATION" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={all} onChange={(e) => setAll(e.target.checked)} />{t("idn.allBranches")}</label>}
      <div className="space-y-2 sm:col-span-2"><Button type="submit" disabled={send.isPending}>{t("idn.sendRequest")}</Button><ErrorLine error={send.error} /></div>
    </form>
  );
}

function Relationships({ accountSub }: { accountSub: string }) {
  const { t } = useTranslation();
  const label = useLabel();
  const [entity, setEntity] = useState<{ kind: string; id: string } | null>(null);
  const [kind, setKind] = useState("ORGANIZATION");
  const [id, setId] = useState("");
  const list = useGet<Relationship[]>(`${ID}/relationships${entity ? `?kind=${entity.kind}&id=${encodeURIComponent(entity.id)}` : ""}`);
  const places = useGet<Contexts>(`${ID}/contexts`);
  const who = useWho();
  const allowed = (p: string[]) => p.map((x) => label("permission", x)).join("، ") || t("idn.noPermissions");
  return (
    <>
      {!!places.data?.organizations?.length && (
        <Section title={t("idn.whereIWork")} id="idn-contexts">
          <p className="text-sm text-muted-foreground">{t("idn.whereIWorkHint")}</p>
          <ul className="divide-y">{places.data.organizations.map((o) => (
            <li key={o.id} className="space-y-1 py-3 text-sm">
              <button type="button" className="font-medium text-primary underline" onClick={() => setEntity({ kind: "ORGANIZATION", id: o.id })}>{who("ORGANIZATION", o.id, o.name)}</button>
              <p className="text-muted-foreground">{allowed(o.permissions)}</p>
              {o.sites.length > 0 && (
                <ul className="ms-4 space-y-1">{o.sites.map((s) => (
                  <li key={s.id}><button type="button" className="text-primary underline" onClick={() => setEntity({ kind: s.kind, id: s.id })}>{who(s.kind, s.id, s.name)}</button> <span className="text-muted-foreground">{allowed(s.permissions)}</span></li>
                ))}</ul>
              )}
            </li>
          ))}</ul>
        </Section>
      )}
      <Section title={entity ? `${label("kind", entity.kind)} ${entity.id}` : t("idn.mine")} id="idn-relationships">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setEntity(id.trim() ? { kind, id: id.trim() } : null); }}>
          <FormField label={t("idn.viewFor")}><select className={control} value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.filter((k) => k !== "ACCOUNT" && k !== "PRODUCT").map((k) => <option key={k} value={k}>{label("kind", k)}</option>)}</select></FormField>
          <FormField label={t("idn.recordId")}><input className={control} dir="auto" value={id} onChange={(e) => setId(e.target.value)} /></FormField>
          <Button type="submit" variant="outline">{t("idn.show")}</Button>
        </form>
        <Rows query={list} empty={t("idn.none")} render={(r) => <RelationshipRow r={r} />} />
      </Section>
      <Section title={t("idn.request")}><RequestForm accountSub={accountSub} /></Section>
    </>
  );
}

function Credentials({ accountSub }: { accountSub: string }) {
  const { t } = useTranslation();
  const label = useLabel();
  const ar = useArabic();
  const send = useSend();
  const list = useGet<Credential[]>(`${ID}/credentials`);
  const [v, setV] = useState<Record<string, string>>({});
  const field = (k: string) => ({ className: control, dir: "auto" as const, name: k, value: v[k] ?? "", onChange: (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value })) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const subjectKind = v.subjectKind || "ACCOUNT";
    const body: Record<string, unknown> = { subject: { kind: subjectKind, id: (v.subjectId ?? "").trim() || accountSub }, type: v.type || CREDENTIAL_TYPES[0], issuer: v.issuer, number: v.number, effectiveFrom: new Date(v.effectiveFrom).toISOString(), evidenceRef: v.evidenceRef };
    if (v.expiresAt) body.expiresAt = new Date(v.expiresAt).toISOString();
    send.mutate({ path: `${ID}/credentials`, body }, { onSuccess: () => setV({}) });
  };
  return (
    <>
      <Section title={t("idn.credentials")} id="idn-credentials">
        <Rows query={list} empty={t("idn.none")} render={(c) => (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{label("credential", c.type)} · {c.issuer} · {c.number}{c.expiresAt ? ` · ${t("idn.until")} ${when(c.expiresAt, ar)}` : ""}</span>
            <StatusChip tone={tone(c.effectiveStatus)}>{label("status", c.effectiveStatus)}</StatusChip>
          </div>
        )} />
      </Section>
      <Section title={t("idn.addCredential")}>
        <p className="text-sm text-muted-foreground">{t("idn.credentialHint")}</p>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" data-testid="idn-credential-form">
          <FormField label={t("idn.heldBy")}><select {...field("subjectKind")}>{["ACCOUNT", "PRACTITIONER", "FACILITY", "ORGANIZATION"].map((k) => <option key={k} value={k}>{label("kind", k)}</option>)}</select></FormField>
          <FormField label={t("idn.recordId")} hint={t("idn.fromIdHint")}><input {...field("subjectId")} /></FormField>
          <FormField label={t("idn.credentialType")}><select {...field("type")}>{CREDENTIAL_TYPES.map((k) => <option key={k} value={k}>{label("credential", k)}</option>)}</select></FormField>
          <FormField label={t("idn.issuer")} required><input {...field("issuer")} required /></FormField>
          <FormField label={t("idn.number")} required><input {...field("number")} required /></FormField>
          <FormField label={t("idn.effectiveFrom")} required><input {...field("effectiveFrom")} type="date" required /></FormField>
          <FormField label={t("idn.endDate")}><input {...field("expiresAt")} type="date" /></FormField>
          <FormField label={t("idn.evidence")} required><input {...field("evidenceRef")} required /></FormField>
          <div className="space-y-2 sm:col-span-2"><Button type="submit" disabled={send.isPending}>{t("idn.submit")}</Button><ErrorLine error={send.error} /></div>
        </form>
      </Section>
    </>
  );
}

function Claims({ me, token }: { me: Mine; token: string }) {
  const { t } = useTranslation();
  const label = useLabel();
  const who = useWho();
  const [sent, setSent] = useState(false);
  return (
    <>
      {me.toConfirm.length > 0 && (
        <Section title={t("idn.toConfirm")} id="idn-confirm">
          <p className="text-sm text-muted-foreground">{t("idn.toConfirmHint")}</p>
          <ul className="divide-y">{me.toConfirm.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span>{who("PRACTITIONER", c.practitionerId, c.practitioner)}</span><ActionButton path={`${ID}/claims/${c.id}/confirm`}>{t("idn.confirmPerson")}</ActionButton></li>
          ))}</ul>
        </Section>
      )}
      <Section title={t("idn.claim")} id="idn-claim">
        <p className="text-sm text-muted-foreground">{t("idn.claimHint")}</p>
        <ActionForm path={`${ID}/claims/redeem`} submit={t("idn.submit")} testId="idn-claim-form" extra={token ? { token } : undefined} fields={[
          ...(token ? [] : [{ name: "token", label: t("idn.claimCode"), required: true }]),
          { name: "evidenceRef", label: t("idn.evidence"), required: true },
        ]} />
        {me.claims.length > 0 && <ul className="divide-y">{me.claims.map((c: Claim) => <li key={c.id} className="flex justify-between gap-2 py-2 text-sm"><span>{c.id}</span><StatusChip tone={tone(c.status)}>{label("status", c.status)}</StatusChip></li>)}</ul>}
      </Section>
      <Section title={t("idn.dispute")}>
        <p className="text-sm text-muted-foreground">{t("idn.disputeHint")}</p>
        <ActionForm path={`${ID}/account-disputes`} submit={t("idn.submit")} onDone={() => setSent(true)} fields={[{ name: "licenceNumber", label: t("idn.licenceNumber"), required: true }, { name: "evidenceRef", label: t("idn.evidence"), required: true }]} />
        {sent && <p role="status" className="text-sm font-medium">{t("idn.disputeReceived")}</p>}
      </Section>
    </>
  );
}

function Notices({ notices }: { notices: Notice[] }) {
  const { t } = useTranslation();
  const label = useLabel();
  const ar = useArabic();
  return (
    <Section title={t("idn.notices")} id="idn-notices">
      {notices.length === 0 ? <p className="text-sm text-muted-foreground">{t("idn.none")}</p> : (
        <ul className="divide-y">{notices.map((n) => (
          <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <span className={n.readAt ? "text-muted-foreground" : "font-medium"}>{label("notice", n.kind)} · {when(n.dueAt ?? n.createdAt, ar)}</span>
            {!n.readAt && <ActionButton path={`${ID}/notices/${n.id}/read`}>{t("idn.markRead")}</ActionButton>}
          </li>
        ))}</ul>
      )}
    </Section>
  );
}

function Body() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("claim") ?? "";
  const [tab, setTab] = useState(token ? "claims" : "relationships");
  const me = useGet<Mine>(`${ID}/me`);
  if (me.error) return <ErrorLine error={me.error} />;
  if (!me.data) return null;
  const unread = me.data.notices.filter((n) => !n.readAt).length;
  return (
    <div className="mx-auto max-w-3xl space-y-4" data-testid="identity-page">
      <PageHeader title={t("idn.title")} hint={t("idn.hint")} icon={<IdCard />} />
      <p className="text-sm text-muted-foreground">{t("idn.yourId")}: <code dir="ltr">{me.data.accountSub}</code></p>
      <Tabs current={tab} onChange={setTab} tabs={[["relationships", t("idn.relationships")], ["credentials", t("idn.credentials")], ["claims", t("idn.claimsTab")], ["notices", unread ? `${t("idn.notices")} (${unread})` : t("idn.notices")]]} />
      {tab === "relationships" && <Relationships accountSub={me.data.accountSub} />}
      {tab === "credentials" && <Credentials accountSub={me.data.accountSub} />}
      {tab === "claims" && <Claims me={me.data} token={token} />}
      {tab === "notices" && <Notices notices={me.data.notices} />}
      <Link className="text-sm text-primary underline" to="/account">{t("idn.backToAccount")}</Link>
    </div>
  );
}

export default function IdentityPage() {
  return <FeatureGate flag={IDENTITY_FLAG}><Body /></FeatureGate>;
}
