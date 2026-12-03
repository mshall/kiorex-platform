import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/auth/AuthProvider";
import { useDiff, useInForce, usePccActions, useVersion, useVersions, type ConfigVersion } from "@/api/payControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { when } from "@/components/dash/Dash";
import { safeRef } from "@/lib/payControl";
import { StepUpNotice } from "@/pages/internal/InternalPages";
import { Chip, Empty, Mono, Panel, Table } from "./shared";
import { useIsSuper } from "./ProvidersPage";

const vTone = (s: string) => (s === "ACTIVE" ? "success" : s === "PENDING_APPROVAL" || s === "APPROVED" ? "warning" : s === "REJECTED" || s === "ROLLED_BACK" ? "danger" : "neutral") as "success" | "warning" | "danger" | "neutral";
const short = (v: unknown) => { const x = JSON.stringify(v); return x === undefined ? "-" : x.length > 120 ? `${x.slice(0, 117)}…` : x; };

/**
 * Governance (mandate sections 12, 30): every version of the payment control plane, the second-person approval, field diffs, audit trail, rollback (a NEW version on the same
 * approval path), emergency stops (one person on, a different person off) and credential status by reference name. The API enforces who may do what; the console never
 * approves its own author's change (the API refuses it too).
 */
export default function GovernancePage() {
  const { t, i18n } = useTranslation(); const isSuper = useIsSuper(); const me = useAuth().user?.sub;
  const v = useVersions(); const act = usePccActions();
  const [sel, setSel] = useState<string | null>(null); const [reject, setReject] = useState<{ id: string; reason: string } | null>(null);
  const [rb, setRb] = useState<{ version: number; reason: string } | null>(null);
  const list = [...(v.data ?? [])].sort((a, b) => b.version - a.version);
  const actions = (x: ConfigVersion) => {
    const mine = !!me && x.createdBy === me;
    return (
      <span className="flex flex-wrap gap-1">
        <Button size="sm" variant={sel === x.id ? "default" : "outline"} aria-expanded={sel === x.id} onClick={() => setSel(sel === x.id ? null : x.id)} data-testid={`diff-${x.version}`}>{t("pcc.gov.diff")}</Button>
        {isSuper && x.status === "PENDING_APPROVAL" && <>
          <Button size="sm" disabled={mine || act.approve.isPending} title={mine ? t("pcc.gov.notOwn") : undefined} onClick={() => act.approve.mutate(x.id)} data-testid={`approve-${x.version}`}>{t("pcc.gov.approve")}</Button>
          <Button size="sm" variant="outline" disabled={mine} onClick={() => setReject({ id: x.id, reason: "" })} data-testid={`reject-${x.version}`}>{t("pcc.gov.reject")}</Button>
        </>}
        {isSuper && (x.status === "SUPERSEDED" || x.status === "ROLLED_BACK") && <Button size="sm" variant="outline" onClick={() => setRb({ version: x.version, reason: "" })} data-testid={`rollback-${x.version}`}>{t("pcc.gov.rollback")}</Button>}
      </span>
    );
  };
  return (
    <div className="grid gap-4 xl:grid-cols-2" data-testid="pcc-governance">
      <Panel id="versions" title={t("pcc.gov.versions")} hint={t("pcc.gov.versionsHint")} q={[v]} className="xl:col-span-2">
        {v.data && <Table testid="versions" caption={t("pcc.gov.versions")} head={[t("pcc.col.version"), t("pcc.col.status"), t("pcc.col.reason"), t("pcc.col.author"), t("pcc.col.effective"), ""]}
          rows={list.map((x) => [<span key="v" className="kx-label-num font-semibold">v{x.version}</span>, <Chip key="s" tone={vTone(x.status)}>{t(`pcc.vstatus.${x.status}`, { defaultValue: x.status })}</Chip>, <span key="r" className="line-clamp-2 max-w-xs">{x.reason ?? "-"}</span>, <Mono key="a">{x.createdBy ?? "-"}</Mono>, when(x.effectiveFrom ?? x.createdAt, i18n.language), actions(x)])} />}
        <StepUpNotice error={act.approve.error ?? act.reject.error ?? act.rollback.error} />
        {reject && (
          <form className="grid gap-2 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); act.reject.mutate({ id: reject.id, reason: reject.reason.trim() }, { onSuccess: () => setReject(null) }); }} data-testid="reject-form">
            <Label htmlFor="gov-reject">{t("pcc.gov.rejectReason")}</Label><Textarea id="gov-reject" required minLength={10} value={reject.reason} onChange={(e) => setReject({ ...reject, reason: e.target.value })} />
            <div className="flex gap-2"><Button type="submit" variant="destructive" disabled={reject.reason.trim().length < 10}>{t("pcc.gov.reject")}</Button><Button type="button" variant="ghost" onClick={() => setReject(null)}>{t("pcc.close")}</Button></div>
          </form>
        )}
        {rb && (
          <form className="grid gap-2 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); act.rollback.mutate({ toVersion: rb.version, reason: rb.reason.trim() }, { onSuccess: () => setRb(null) }); }} data-testid="rollback-form">
            <p className="text-sm">{t("pcc.gov.rollbackExplain", { v: rb.version })}</p>
            <Label htmlFor="gov-rb">{t("pcc.propose.reason")}</Label><Textarea id="gov-rb" required minLength={10} value={rb.reason} onChange={(e) => setRb({ ...rb, reason: e.target.value })} />
            <div className="flex gap-2"><Button type="submit" disabled={rb.reason.trim().length < 10 || act.rollback.isPending}>{t("pcc.gov.rollbackGo")}</Button><Button type="button" variant="ghost" onClick={() => setRb(null)}>{t("pcc.close")}</Button></div>
          </form>
        )}
        {act.rollback.data && <p role="status" className="text-sm text-success">{t("pcc.propose.done", { version: act.rollback.data.version })}</p>}
      </Panel>
      {sel && <DiffPanel id={sel} />}
      <KillSwitches />
      <Credentials />
    </div>
  );
}

function DiffPanel({ id }: { id: string }) {
  const { t, i18n } = useTranslation(); const d = useDiff(id); const v = useVersion(id);
  return (
    <>
      <Panel id="diff" title={t("pcc.gov.diffTitle", { v: d.data?.version ?? "" })} hint={d.data?.against ? t("pcc.gov.against", { v: d.data.against.version }) : t("pcc.gov.againstDefault")} q={[d]}>
        {d.data && (d.data.changes.length ? <ul className="grid gap-1.5 text-xs" data-testid="diff-list" dir="ltr">{d.data.changes.map((c) => (
          <li key={c.path} className="rounded-md border p-2"><span className="font-mono font-semibold">{c.path}</span> <Chip tone={c.kind === "removed" ? "danger" : c.kind === "added" ? "success" : "warning"}>{t(`pcc.gov.kind.${c.kind}`)}</Chip>
            {c.kind !== "added" && <div className="mt-1 break-all font-mono text-destructive">- {short(c.before)}</div>}{c.kind !== "removed" && <div className="break-all font-mono text-success">+ {short(c.after)}</div>}</li>))}</ul> : <Empty text={t("pcc.gov.noChanges")} />)}
      </Panel>
      <Panel id="audit" title={t("pcc.gov.audit")} q={[v]}>
        {v.data && <Table testid="audit" caption={t("pcc.gov.audit")} head={[t("pcc.col.when"), t("pcc.col.action"), t("pcc.col.actor")]} rows={(v.data.audit ?? []).map((a) => [when(a.createdAt, i18n.language), <Mono key="a">{a.action}</Mono>, <Mono key="b">{a.actor}</Mono>])} />}
      </Panel>
    </>
  );
}

/** Emergency controls: one ops person stops NEW payments for an account or a whole provider (follow-ups continue); lifting needs a request and a second, different person. */
function KillSwitches() {
  const { t, i18n } = useTranslation(); const cp = useInForce(); const act = usePccActions(); const me = useAuth().user?.sub;
  const [f, setF] = useState({ target: "", reason: "" });
  const doc = cp.data?.doc;
  const targets = [...(doc?.providerAccounts.map((a) => a.id) ?? []), ...(doc?.providers.map((p) => `provider:${p.id}`) ?? [])];
  const submit = (e: FormEvent) => { e.preventDefault(); act.kill.mutate({ target: f.target, reason: f.reason.trim() }, { onSuccess: () => setF({ target: "", reason: "" }) }); };
  return (
    <Panel id="kill-switches" title={t("pcc.gov.emergency")} hint={t("pcc.gov.emergencyHint")} q={[cp]}>
      {cp.data && (cp.data.killSwitches.length ? <Table testid="kill-switches" caption={t("pcc.gov.emergency")} head={[t("pcc.col.target"), t("pcc.col.reason"), t("pcc.col.actor"), t("pcc.col.when"), ""]}
        rows={cp.data.killSwitches.map((k) => [<Mono key="t">{k.target}</Mono>, k.reason, <Mono key="a">{k.activatedBy}</Mono>, when(k.activatedAt, i18n.language),
          !k.liftRequestedBy ? <Button key="b" size="sm" variant="outline" onClick={() => act.requestLift.mutate(k.id)} data-testid={`request-lift-${k.id}`}>{t("pcc.gov.requestLift")}</Button>
            : <Button key="b" size="sm" disabled={k.liftRequestedBy === me} title={k.liftRequestedBy === me ? t("pcc.gov.secondPerson") : undefined} onClick={() => act.lift.mutate(k.id)} data-testid={`lift-${k.id}`}>{t("pcc.gov.lift")}</Button>])} /> : <p className="text-sm text-success" data-testid="no-stops">{t("pcc.gov.noStops")}</p>)}
      <form onSubmit={submit} className="grid gap-2 rounded-lg border border-destructive/40 p-3" data-testid="kill-form">
        <h3 className="text-sm font-semibold">{t("pcc.gov.stopNew")}</h3>
        <div><Label htmlFor="ks-target">{t("pcc.col.target")}</Label><select id="ks-target" required className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}><option value="">{t("pcc.gov.pickTarget")}</option>{targets.map((x) => <option key={x} value={x}>{x}</option>)}</select></div>
        <div><Label htmlFor="ks-reason">{t("pcc.col.reason")}</Label><Input id="ks-reason" required minLength={10} maxLength={300} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></div>
        <Button type="submit" variant="destructive" disabled={!f.target || f.reason.trim().length < 10 || act.kill.isPending} data-testid="kill-go">{t("pcc.gov.stopGo")}</Button>
      </form>
      <StepUpNotice error={act.kill.error ?? act.requestLift.error ?? act.lift.error} />
    </Panel>
  );
}

/** Credential status by reference NAME across all accounts. The API never returns a value; a string that is not a reference is masked anyway. Resolution status per account is on the provider page. */
function Credentials() {
  const { t } = useTranslation(); const cp = useInForce(); const doc = cp.data?.doc;
  return (
    <Panel id="credentials-all" title={t("pcc.gov.credentials")} hint={t("pcc.gov.credentialsHint")} q={[cp]}>
      {doc && <Table testid="credentials-all" caption={t("pcc.gov.credentials")} head={[t("pcc.col.account"), t("pcc.col.name"), t("pcc.col.reference")]}
        rows={doc.providerAccounts.flatMap((a) => Object.entries(a.secretRefs).map(([k, ref]) => [<Mono key="a">{a.id}</Mono>, <Mono key="k">{k}</Mono>, <Mono key="r">{safeRef(ref)}</Mono>]))} />}
      {doc?.productCallbacks?.length ? <Table testid="callbacks" caption={t("pcc.gov.callbacks")} head={[t("pcc.col.product"), t("pcc.col.url"), t("pcc.col.reference")]} rows={doc.productCallbacks.map((c) => [c.product, <Mono key="u">{c.url}</Mono>, <Mono key="r">{safeRef(c.secretRef)}</Mono>])} /> : null}
    </Panel>
  );
}
