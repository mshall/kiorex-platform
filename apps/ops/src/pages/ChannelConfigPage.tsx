import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/api/errors";
import { type CfgChannel, type ChannelCfgRow, type TestResult, useChannelCfgActions, useChannelsCatalogue, useChannelsOverview, useDeadLetters } from "@/api/channelConfig";
import { DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { StatusChip, type Tone } from "@/components/kit";
import { CardSkeleton, ErrorState } from "@/components/states";

const field = "min-h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";
const modeTone: Record<ChannelCfgRow["mode"], Tone> = { simulated: "warning", sandbox: "info", live: "success" } as never;
const stateTone: Record<string, Tone> = { PASS: "success", FAIL: "danger", PENDING: "warning", NA: "neutral" } as never;

/**
 * Channels configuration: payments, WhatsApp messages, WhatsApp assistant, e-mail, SMS. Secrets are never shown, only SET / MISSING. The safe test sends to an allow-listed internal recipient
 * (messaging) or runs a local signature self-test (payments: no vendor call, no payment). The server refuses the actions to anyone but a super admin.
 */
export default function ChannelConfigPage() {
  const { t } = useTranslation();
  const ov = useChannelsOverview(); const cat = useChannelsCatalogue(); const dead = useDeadLetters(); const act = useChannelCfgActions();
  const [sel, setSel] = useState<CfgChannel | null>(null); const [to, setTo] = useState(""); const [res, setRes] = useState<TestResult | null>(null);
  const err = (e: unknown) => toast.error(e instanceof ApiError ? `${e.code}: ${e.message}` : t("states.errorTitle"));
  const cur = ov.data?.channels.find((c) => c.channel === sel);
  const founder = cat.data?.find((c) => c.channel === sel)?.providers.find((p) => p.id === cur?.configuredProvider) ?? cat.data?.find((c) => c.channel === sel)?.providers[0];
  return (
    <div>
      <PageHeader title={t("chcfg.title")} hint={t("chcfg.hint")} actions={<Button variant="outline" onClick={() => void ov.refetch()} disabled={ov.isFetching} data-testid="chcfg-refresh"><RefreshCw className="h-4 w-4" aria-hidden /></Button>} />
      {ov.isLoading ? <CardSkeleton rows={3} /> : ov.error ? <ErrorState error={ov.error} onRetry={() => void ov.refetch()} /> : ov.data && (
        <>
          <p className="mb-2 text-sm" data-testid="chcfg-env">{t("chcfg.environment")}: <b>{ov.data.environment}</b></p>
          {!ov.data.documentLoaded && <p role="note" className="mb-3 rounded-xl border border-dashed bg-muted px-4 py-2 text-sm" data-testid="chcfg-nodoc">{t("chcfg.noDocument")}</p>}
          {ov.data.problems.length > 0 && <ul className="mb-3 list-disc ps-5 text-xs text-destructive" dir="ltr" data-testid="chcfg-problems">{ov.data.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          <DataTable caption={t("chcfg.title")} rows={ov.data.channels} rowKey={(c) => c.channel} empty="-" columns={[
            { key: "c", header: t("chcfg.channel"), cell: (c) => <button className="font-semibold underline" onClick={() => { setSel(c.channel); setRes(null); }} data-testid={`chcfg-${c.channel}`}>{t(`chcfg.channels.${c.channel}`)}</button> },
            { key: "m", header: t("chcfg.mode"), cell: (c) => <StatusChip tone={modeTone[c.mode]}>{t(`chcfg.modes.${c.mode}`)}</StatusChip> },
            { key: "p", header: t("chcfg.provider"), cell: (c) => <span className="text-xs" dir="ltr">{c.configuredProvider ?? "-"}</span> },
            { key: "r", header: t("chcfg.runtime"), cell: (c) => <span className="text-xs" dir="ltr">{c.runtimeMode ?? "-"}</span> },
            { key: "t", header: t("chcfg.testMode"), cell: (c) => <span className="text-xs">{c.testMode.on ? `${t("chcfg.testModeOn")} (${c.testMode.allowlistSize})` : t("chcfg.testModeOff")}</span> },
            { key: "x", header: t("chcfg.problems"), cell: (c) => { const p = [...c.configProblems, ...c.runtimeProblems]; return p.length ? <ul className="list-disc ps-4 text-xs text-destructive" dir="ltr">{p.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul> : <span className="text-xs text-muted-foreground">{t("chcfg.none")}</span>; } },
          ]} />
        </>
      )}
      {sel && cur && (
        <section className="mt-6 grid gap-4 lg:grid-cols-2" aria-label={sel} data-testid="chcfg-detail">
          <div className="rounded-2xl border bg-card p-4">
            <h2 className="mb-2 text-sm font-semibold">{t("chcfg.secrets")}</h2>
            <ul className="space-y-1 text-xs" data-testid="chcfg-secrets">{Object.entries(cur.secrets).map(([k, v]) => <li key={k} dir="ltr"><code>{k}</code>: <b>{v === "SET" ? "SET" : v}</b></li>)}</ul>
            <h2 className="mb-2 mt-4 text-sm font-semibold">{t("chcfg.founder")}</h2>
            <ul className="space-y-1 text-xs" data-testid="chcfg-founder">{(founder?.founderValues ?? []).map((f) => <li key={f.key}><code dir="ltr">{f.key}</code> ({f.required}): {f.needed}</li>)}</ul>
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <h2 className="mb-2 text-sm font-semibold">{t("chcfg.test")}</h2>
            {sel === "payments" ? <p className="mb-2 text-xs text-muted-foreground">{t("chcfg.testPayments")}</p> : <input className={field} dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} placeholder={t("chcfg.testTo")} aria-label={t("chcfg.testTo")} data-testid="chcfg-to" />}
            <Button className="mt-2" disabled={act.test.isPending || (sel !== "payments" && !to)} onClick={() => act.test.mutate({ channel: sel, to: sel === "payments" ? undefined : to }, { onSuccess: setRes, onError: err })} data-testid="chcfg-test">{t("chcfg.testRun")}</Button>
            {res && <pre className="mt-2 overflow-auto rounded-xl bg-muted p-2 text-xs" dir="ltr" data-testid="chcfg-result">{JSON.stringify(res, null, 2)}</pre>}
          </div>
          <div className="rounded-2xl border bg-card p-4 lg:col-span-2">
            <h2 className="mb-2 text-sm font-semibold">{t("chcfg.checklist")}</h2>
            <ol className="space-y-2 text-sm" data-testid="chcfg-checklist">{cur.checklist.map((i) => <li key={i.id} className="flex items-start gap-2"><StatusChip tone={stateTone[i.state]}>{t(`chcfg.state.${i.state}`)}</StatusChip><span>{i.title} <span className="text-xs text-muted-foreground">({i.owner}: {i.evidence})</span></span></li>)}</ol>
          </div>
        </section>
      )}
      <section className="mt-6" aria-label={t("chcfg.dead")}>
        <h2 className="mb-2 text-sm font-semibold">{t("chcfg.dead")}</h2>
        {dead.data && dead.data.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="chcfg-dead-empty">{t("chcfg.deadEmpty")}</p> : (
          <DataTable caption={t("chcfg.dead")} rows={dead.data ?? []} rowKey={(d) => d.id} empty="-" columns={[
            { key: "c", header: t("chcfg.channel"), cell: (d) => d.channel }, { key: "s", header: t("chcfg.state.PENDING"), cell: (d) => <span dir="ltr" className="text-xs">{d.status}{d.deadReason ? ` (${d.deadReason})` : ""}</span> },
            { key: "a", header: t("chcfg.attempts"), cell: (d) => d.attempts }, { key: "e", header: t("chcfg.error"), cell: (d) => <code className="text-xs" dir="ltr">{d.lastError}</code> },
            { key: "x", header: "", cell: (d) => <span className="flex gap-2"><Button variant="outline" onClick={() => act.decide.mutate({ id: d.id, action: "requeue" }, { onError: err })} data-testid={`dl-requeue-${d.id}`}>{t("chcfg.requeue")}</Button><Button variant="outline" onClick={() => act.decide.mutate({ id: d.id, action: "discard" }, { onError: err })}>{t("chcfg.discard")}</Button></span> },
          ]} />
        )}
      </section>
    </div>
  );
}
