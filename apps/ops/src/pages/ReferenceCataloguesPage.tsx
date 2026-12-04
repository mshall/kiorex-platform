import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BookMarked, Download, Lock, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { PageHeader, StatusChip } from "@/components/kit";
import { diffCsv, exportCsv, useCreateImport, useFacets, useImport, useImportAction, useImports, useIssues, useItem, useItems, useOverview, useRestore, useUploadFile, type CatalogueInfo, type CatalogueKind, type Filters, type ImportView, type Overview } from "@/api/referenceCatalogues";
import { asOfOk, emptyFilters, fmtBytes, importActions, isLoinc, LICENCES, licenceTone, needsRelease, parseKind, shortSha, statusTone } from "@/lib/referenceCataloguesLogic";
import { errorCode } from "@/lib/kiorlyMarketsLogic";

function useErrText() {
  const { t } = useTranslation();
  return (e: unknown): string => { const c = errorCode(e); if (c) { const s = t(`refCat.errors.${c}`, { defaultValue: "" }); if (s) return s; } return t("refCat.errors.generic"); };
}
const download = (name: string, text: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

/** Source badge, licence chip, as-of date and (LOINC) release: shown on every list, detail and card so provenance is never separated from the data. */
function Provenance({ c }: { c: CatalogueInfo }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid={`prov-${c.kind}`}>
      <StatusChip tone="brand" data-testid="source-badge">{t(`refCat.source.${c.kind}`)}</StatusChip>
      <StatusChip tone={licenceTone(c.licenceCode)} data-testid="licence-chip">{c.licenceCode ? t(`refCat.licence.${c.licenceCode}`) : t("refCat.licence.PENDING")}</StatusChip>
      {c.asOf ? <span className="text-xs text-muted-foreground" data-testid="as-of">{t("refCat.asOf")}: <bdi>{c.asOf}</bdi></span> : null}
      {c.sourceVersion ? <span className="text-xs text-muted-foreground" data-testid="source-version">{t("refCat.version")}: <bdi>{c.sourceVersion}</bdi></span> : null}
      {c.snapshotSeq > 0 ? <span className="text-xs text-muted-foreground">{t("refCat.snapshot")} <bdi>{c.snapshotSeq}</bdi></span> : null}
    </div>
  );
}

/** The LOINC licence requires this wording wherever LOINC content is shown. */
function Attribution({ c, notice }: { c: CatalogueInfo; notice: string }) {
  const { t } = useTranslation();
  return (
    <aside className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground" data-testid={isLoinc(c.kind) ? "loinc-notice" : "attribution"} aria-label={t("refCat.attribution")}>
      <p dir="ltr" lang="en">{isLoinc(c.kind) ? notice : c.attributionText}</p>
      {isLoinc(c.kind) ? <p className="mt-1">{t("refCat.loincVersionLine", { version: c.sourceVersion ?? t("refCat.none") })} <a className="underline" href="http://loinc.org/license" target="_blank" rel="noreferrer">{t("refCat.loincLicence")}</a></p> : null}
    </aside>
  );
}

function CatalogueCards({ data, kind, onPick }: { data: Overview; kind: CatalogueKind; onPick: (k: CatalogueKind) => void }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="catalogue-cards">
      {data.catalogues.map((c) => (
        <button key={c.kind} type="button" onClick={() => onPick(c.kind)} aria-pressed={kind === c.kind} data-testid={`card-${c.kind}`}
          className={`kx-card min-h-11 p-4 text-start ${kind === c.kind ? "ring-2 ring-primary" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-base font-semibold">{i18n.language.startsWith("ar") && c.nameAr ? c.nameAr : c.name}</h2>
            {c.pendingApprovals ? <StatusChip tone="warning" data-testid={`pending-${c.kind}`}>{t("refCat.pendingApprovals", { count: c.pendingApprovals })}</StatusChip> : null}
          </div>
          <p className="mt-1 text-2xl font-semibold" data-testid={`count-${c.kind}`}><bdi>{c.itemCount.toLocaleString("en-US")}</bdi> <span className="text-sm font-normal text-muted-foreground">{t("refCat.items")}</span></p>
          <div className="mt-2"><Provenance c={c} /></div>
        </button>
      ))}
    </div>
  );
}

function ItemsTab({ c, notice, caps }: { c: CatalogueInfo; notice: string; caps: Overview["capabilities"] }) {
  const { t } = useTranslation(); const errText = useErrText();
  const [f, setF] = useState<Filters>(emptyFilters()); const [applied, setApplied] = useState<Filters>(emptyFilters()); const [open, setOpen] = useState<string | null>(null); const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { const id = setTimeout(() => setApplied(f), 300); return () => clearTimeout(id); }, [f]);
  const facets = useFacets(c.kind); const q = useItems(c.kind, applied);
  const rows = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const set = (p: Partial<Filters>) => setF((x) => ({ ...x, ...p }));
  const sel = "min-h-11 rounded-md border bg-background px-2 text-sm";
  const doExport = async () => { setMsg(null); try { download(`${c.kind.toLowerCase()}-snapshot-${c.snapshotSeq}.csv`, await exportCsv(c.kind, applied)); } catch (e) { setMsg(errText(e)); } };
  void caps;
  return (
    <section aria-label={t("refCat.tabs.items")} data-testid="items-tab">
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <Label htmlFor="rc-q" className="sr-only">{t("refCat.search")}</Label>
          <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input id="rc-q" className="ps-9" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder={t(`refCat.searchPlaceholder.${c.kind}`)} data-testid="items-search" />
        </div>
        {([["form", facets.data?.form, `refCat.filter.form.${c.kind}`], ["group", facets.data?.group, `refCat.filter.group.${c.kind}`], ["lifecycle", facets.data?.lifecycle, `refCat.filter.lifecycle.${c.kind}`]] as const).map(([k, opts, label]) => (
          <div key={k}><Label htmlFor={`rc-${k}`} className="sr-only">{t(label)}</Label>
            <select id={`rc-${k}`} className={sel} value={f[k]} onChange={(e) => set({ [k]: e.target.value } as Partial<Filters>)} data-testid={`filter-${k}`}><option value="">{t(label)}</option>{(opts ?? []).map((o) => <option key={o} value={o}>{o}</option>)}</select></div>
        ))}
        <div><Label htmlFor="rc-status" className="sr-only">{t("refCat.filter.status")}</Label>
          <select id="rc-status" className={sel} value={f.status} onChange={(e) => set({ status: e.target.value })} data-testid="filter-status"><option value="">{t("refCat.status.ACTIVE")}</option><option value="WITHDRAWN">{t("refCat.status.WITHDRAWN")}</option><option value="ALL">{t("refCat.filter.all")}</option></select></div>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.hasArabic} onChange={(e) => set({ hasArabic: e.target.checked })} data-testid="filter-arabic" />{t("refCat.filter.hasArabic")}</label>
        {c.kind === "DRUG_EG" ? <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.hasGtin} onChange={(e) => set({ hasGtin: e.target.checked })} />{t("refCat.filter.hasGtin")}</label> : null}
        <Button variant="outline" onClick={() => void doExport()} disabled={!c.exportAllowed || c.snapshotSeq === 0} title={!c.exportAllowed ? t("refCat.exportOff") : undefined} data-testid="export-btn"><Download aria-hidden="true" />{t("refCat.export")}</Button>
      </div>
      {!c.exportAllowed ? <p className="mb-2 text-xs text-muted-foreground" data-testid="export-off">{t("refCat.exportOff")}</p> : null}
      {msg ? <p role="alert" className="mb-2 text-sm text-destructive">{msg}</p> : null}
      <div className="mb-3"><Attribution c={c} notice={notice} /></div>
      {q.isLoading ? <CardSkeleton rows={2} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : rows.length === 0 ? (
        c.snapshotSeq === 0
          ? <EmptyState title={t(`refCat.empty.${c.kind}.title`)} hint={t(`refCat.empty.${c.kind}.hint`)} />
          : <EmptyState art="search" title={t("refCat.noMatch")} />
      ) : (
        <div className="overflow-x-auto rounded-lg border" tabIndex={0} aria-label={t("refCat.tabs.items")}>
          <table className="w-full min-w-[900px] text-sm" data-testid="items-table">
            <caption className="sr-only">{t(`refCat.source.${c.kind}`)}</caption>
            <thead className="bg-muted/60"><tr>{["code", "nameEn", "nameAr", "subtitle", "form", "status", "source", "version", "asOf"].map((k) => <th key={k} scope="col" className="px-2 py-2 text-start font-semibold">{t(`refCat.col.${c.kind}.${k}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.itemKey} className="border-t hover:bg-muted/30" data-testid={`row-${r.itemKey}`}>
                <td className="px-2 py-1.5 font-mono" dir="ltr"><button type="button" className="min-h-11 underline-offset-2 hover:underline" onClick={() => setOpen(r.itemKey)} data-testid={`open-${r.itemKey}`}>{r.code}</button></td>
                <td className="px-2 py-1.5">{r.nameEn}</td><td className="px-2 py-1.5" dir="rtl" lang="ar">{r.nameAr ?? <span className="text-muted-foreground">-</span>}</td>
                <td className="px-2 py-1.5">{r.subtitle ?? ""}</td><td className="px-2 py-1.5">{r.form ?? ""}</td>
                <td className="px-2 py-1.5"><StatusChip tone={r.status === "ACTIVE" ? "success" : "danger"}>{t(`refCat.status.${r.status}`)}</StatusChip>{r.lifecycle ? <span className="ms-1 text-xs text-muted-foreground">{r.lifecycle}</span> : null}</td>
                <td className="px-2 py-1.5"><StatusChip tone="brand" dot={false}>{t(`refCat.source.${c.kind}`)}</StatusChip> <StatusChip tone={licenceTone(r.source.licenceCode)} dot={false}>{t(`refCat.licence.${r.source.licenceCode}`, { defaultValue: r.source.licenceCode })}</StatusChip></td>
                <td className="px-2 py-1.5" dir="ltr">v{r.version}</td><td className="px-2 py-1.5" dir="ltr">{r.source.asOf}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {q.hasNextPage ? <div className="mt-3 text-center"><Button variant="outline" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage} data-testid="load-more">{t("refCat.loadMore")}</Button></div> : null}
      {open ? <ItemDialog kind={c.kind} itemKey={open} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}

function ItemDialog({ kind, itemKey, onClose }: { kind: CatalogueKind; itemKey: string; onClose: () => void }) {
  const { t } = useTranslation(); const q = useItem(kind, itemKey);
  const cur = q.data?.current;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto" data-testid="item-dialog">
        <DialogHeader><DialogTitle><bdi>{itemKey}</bdi> {cur?.nameEn}</DialogTitle><DialogDescription>{t("refCat.detail.readOnly")}</DialogDescription></DialogHeader>
        {q.isLoading ? <CardSkeleton rows={1} /> : q.error || !cur ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
          <div className="grid gap-4">
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
              {Object.entries(cur.payload).filter(([, v]) => v !== null && v !== "").map(([k, v]) => (<div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd dir="auto" className="break-words">{String(v)}</dd></div>))}
            </dl>
            <div><h3 className="mb-1 text-sm font-semibold">{t("refCat.detail.history")}</h3>
              <ul className="space-y-1 text-sm" data-testid="item-history">{q.data!.history.map((h) => (
                <li key={h.version} className="rounded border px-2 py-1" data-testid={`hist-${h.version}`}><bdi>v{h.version}</bdi> · {h.status} · {t("refCat.snapshot")} <bdi>{h.snapshotSeq}</bdi> · {h.source.name} · <bdi>{h.source.asOf}</bdi>{h.source.sourceVersion ? <> · <bdi>{h.source.sourceVersion}</bdi></> : null}{h.evidenceRef ? <span className="block text-xs text-muted-foreground">{t("refCat.evidence")}: {h.evidenceRef}</span> : null}</li>))}</ul></div>
            {isLoinc(kind) && cur.payload.externalCopyrightNotice ? <p className="rounded border border-warning bg-warning-soft p-2 text-xs" data-testid="third-party-notice">{String(cur.payload.externalCopyrightNotice)}</p> : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ───────────── imports ─────────────

function NewImportDialog({ kind, onClose, onCreated }: { kind: CatalogueKind; onClose: () => void; onCreated: (i: ImportView) => void }) {
  const { t } = useTranslation(); const errText = useErrText(); const mut = useCreateImport();
  const [f, setF] = useState({ sourceName: "", sourceAsOf: "", licenceCode: LICENCES[kind][0]!, licenceEvidenceRef: "", sourceVersion: "", mode: "FULL", note: "" });
  const [err, setErr] = useState<string | null>(null);
  const bad = f.sourceName.trim().length < 3 || f.licenceEvidenceRef.trim().length < 5 || !asOfOk(f.sourceAsOf) || (needsRelease(kind, f.licenceCode) && !f.sourceVersion.trim());
  const submit = () => { if (bad || mut.isPending) return; setErr(null); mut.mutate({ kind, body: { ...f, sourceVersion: f.sourceVersion.trim() || undefined, note: f.note.trim() || undefined } }, { onSuccess: onCreated, onError: (e) => setErr(errText(e)) }); };
  const row = (id: string, label: string, el: React.ReactNode, hint?: string) => <div><Label htmlFor={id}>{label}</Label>{el}{hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}</div>;
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !mut.isPending) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto" data-testid="new-import-dialog">
        <DialogHeader><DialogTitle>{t("refCat.new.title")}</DialogTitle><DialogDescription>{t(`refCat.new.intro.${kind}`)}</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          {row("ni-src", t("refCat.new.sourceName"), <Input id="ni-src" value={f.sourceName} maxLength={300} onChange={(e) => setF({ ...f, sourceName: e.target.value })} data-testid="ni-source" />, t("refCat.new.sourceNameHint"))}
          {row("ni-asof", t("refCat.new.asOf"), <Input id="ni-asof" type="date" dir="ltr" className="max-w-48" value={f.sourceAsOf} onChange={(e) => setF({ ...f, sourceAsOf: e.target.value })} data-testid="ni-asof" />)}
          {row("ni-lic", t("refCat.new.licence"), <select id="ni-lic" className="min-h-11 w-full rounded-md border bg-background px-2 text-sm" value={f.licenceCode} onChange={(e) => setF({ ...f, licenceCode: e.target.value })} data-testid="ni-licence">{[...LICENCES[kind], "TEST_FIXTURE"].map((l) => <option key={l} value={l}>{t(`refCat.licence.${l}`)}</option>)}</select>, f.licenceCode === "TEST_FIXTURE" ? t("refCat.new.testFixture") : undefined)}
          {row("ni-ev", t("refCat.new.evidence"), <Input id="ni-ev" value={f.licenceEvidenceRef} maxLength={500} onChange={(e) => setF({ ...f, licenceEvidenceRef: e.target.value })} data-testid="ni-evidence" />, t(`refCat.new.evidenceHint.${kind}`))}
          {isLoinc(kind) || kind === "RAD_LOINC_PLAYBOOK" ? row("ni-ver", t("refCat.new.version"), <Input id="ni-ver" dir="ltr" className="max-w-48" value={f.sourceVersion} maxLength={100} onChange={(e) => setF({ ...f, sourceVersion: e.target.value })} data-testid="ni-version" />, t("refCat.new.versionHint")) : row("ni-ver2", t("refCat.new.versionOptional"), <Input id="ni-ver2" dir="ltr" className="max-w-48" value={f.sourceVersion} maxLength={100} onChange={(e) => setF({ ...f, sourceVersion: e.target.value })} />)}
          {row("ni-mode", t("refCat.new.mode"), <select id="ni-mode" className="min-h-11 w-full rounded-md border bg-background px-2 text-sm" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} data-testid="ni-mode"><option value="FULL">{t("refCat.new.modeFull")}</option><option value="DELTA">{t("refCat.new.modeDelta")}</option></select>)}
          {row("ni-note", t("refCat.new.note"), <Textarea id="ni-note" rows={2} maxLength={1000} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />)}
          {err ? <p role="alert" className="text-sm text-destructive" data-testid="ni-error">{err}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={mut.isPending}>{t("refCat.cancel")}</Button><Button onClick={submit} disabled={bad || mut.isPending} data-testid="ni-create">{t("refCat.new.create")}</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ImportDetail({ id, caps, onClose }: { id: string; caps: Overview["capabilities"]; onClose: () => void }) {
  const { t } = useTranslation(); const errText = useErrText();
  const q = useImport(id); const [sev, setSev] = useState(""); const issues = useIssues(id, sev);
  const up = useUploadFile(); const act = useImportAction(); const fileRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null); const [ack, setAck] = useState(false); const [note, setNote] = useState("");
  const i = q.data; const a = i ? importActions(i, caps) : null; const d = i?.diff ?? null;
  const run = (action: "submit" | "cancel" | "approve" | "reject" | "rediff", body?: Record<string, unknown>) => { setErr(null); act.mutate({ id, action, body }, { onError: (e) => setErr(errText(e)) }); };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto" data-testid="import-dialog">
        <DialogHeader><DialogTitle>{t("refCat.imp.title")} <bdi className="font-mono text-sm">{id.slice(0, 12)}</bdi></DialogTitle><DialogDescription>{i ? `${i.sourceName} · ${i.sourceAsOf}` : ""}</DialogDescription></DialogHeader>
        {q.isLoading || !i || !a ? <CardSkeleton rows={1} /> : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2"><StatusChip tone={statusTone(i.status)} data-testid="import-status">{t(`refCat.imp.status.${i.status}`)}</StatusChip>
              <StatusChip tone={licenceTone(i.licenceCode)}>{t(`refCat.licence.${i.licenceCode}`)}</StatusChip><span className="text-xs text-muted-foreground">{t(`refCat.imp.mode.${i.mode}`)}</span>
              {i.restoreOfSeq ? <span className="text-xs text-muted-foreground">{t("refCat.imp.restoreOf", { seq: i.restoreOfSeq })}</span> : null}</div>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[11rem_1fr]">
              <dt className="text-muted-foreground">{t("refCat.new.evidence")}</dt><dd className="break-words">{i.licenceEvidenceRef}</dd>
              {i.sourceVersion ? <><dt className="text-muted-foreground">{t("refCat.version")}</dt><dd dir="ltr">{i.sourceVersion}</dd></> : null}
              <dt className="text-muted-foreground">{t("refCat.imp.maker")}</dt><dd dir="ltr">{i.createdByEmail ?? i.createdBy}</dd>
              {i.fileName ? <><dt className="text-muted-foreground">{t("refCat.imp.file")}</dt><dd dir="ltr">{i.fileName} · {fmtBytes(i.fileBytes)} · sha256 {shortSha(i.fileSha256)}</dd></> : null}
              {i.decidedBy ? <><dt className="text-muted-foreground">{t("refCat.imp.decidedBy")}</dt><dd dir="ltr" data-testid="decided-by">{i.decidedBy}{i.decisionNote ? ` · ${i.decisionNote}` : ""}</dd></> : null}
            </dl>
            {a.upload ? (
              <div><Label htmlFor="imp-file">{t("refCat.imp.chooseFile")}</Label>
                <div className="flex flex-wrap items-center gap-2"><input id="imp-file" ref={fileRef} type="file" accept=".csv,.tsv,.txt,.xlsx" className="text-sm" data-testid="file-input" />
                  <Button onClick={() => { const f = fileRef.current?.files?.[0]; if (f) { setErr(null); up.mutate({ id, file: f }, { onError: (e) => setErr(errText(e)) }); } }} disabled={up.isPending} data-testid="file-upload">{up.isPending ? t("refCat.working") : t("refCat.imp.upload")}</Button></div>
                <p className="mt-1 text-xs text-muted-foreground">{t("refCat.imp.fileHint")}</p></div>
            ) : null}
            {i.rowCount > 0 || i.errorCount > 0 ? (
              <section aria-label={t("refCat.imp.report")} data-testid="validation-report">
                <h3 className="text-sm font-semibold">{t("refCat.imp.report")}</h3>
                <p className="text-sm"><span data-testid="row-count">{t("refCat.imp.rows", { count: i.rowCount })}</span> · <span className={i.errorCount ? "font-semibold text-destructive" : ""} data-testid="error-count">{t("refCat.imp.errors", { count: i.errorCount })}</span> · <span data-testid="warning-count">{t("refCat.imp.warnings", { count: i.warningCount })}</span></p>
                {i.mapping?._detected ? <p className="mt-1 text-xs text-muted-foreground" dir="ltr" data-testid="mapping">{Object.entries(i.mapping._detected).map(([k, v]) => `${v} → ${k}`).join(" · ")}</p> : null}
                {i.distinctValues?.unmappedColumns?.length ? <p className="text-xs text-muted-foreground">{t("refCat.imp.unmapped")}: {i.distinctValues.unmappedColumns.map((u) => u.value).join(", ")}</p> : null}
                {(i.errorCount || i.warningCount) ? (
                  <div className="mt-2"><select aria-label={t("refCat.imp.severity")} className="min-h-11 rounded-md border bg-background px-2 text-sm" value={sev} onChange={(e) => setSev(e.target.value)}><option value="">{t("refCat.filter.all")}</option><option value="ERROR">{t("refCat.imp.errorsOnly")}</option><option value="WARNING">{t("refCat.imp.warningsOnly")}</option></select>
                    <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs" data-testid="issue-list">{(issues.data?.items ?? []).map((x) => <li key={x.id} className={x.severity === "ERROR" ? "text-destructive" : ""}><bdi>{x.rowNo ? t("refCat.imp.row", { n: x.rowNo }) : t("refCat.imp.file")}</bdi> · <bdi>{x.code}</bdi> · {x.message}</li>)}</ul></div>
                ) : null}
              </section>
            ) : null}
            {d ? (
              <section aria-label={t("refCat.imp.diff")} data-testid="diff">
                <h3 className="text-sm font-semibold">{t("refCat.imp.diff")}</h3>
                <ul className="mt-1 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">{(["added", "changed", "unchanged", "withdrawn", "reinstated"] as const).map((k) => <li key={k} className="rounded border px-2 py-1" data-testid={`diff-${k}`}><span className="block text-xs text-muted-foreground">{t(`refCat.imp.diffKind.${k}`)}</span><bdi className="text-lg font-semibold">{d[k]}</bdi></li>)}</ul>
                {d.largeRemoval ? <p role="alert" className="mt-2 rounded border border-warning bg-warning-soft p-2 text-sm" data-testid="large-removal">{t("refCat.imp.largeRemoval", { n: d.withdrawn, of: d.currentActive })}</p> : null}
                {d.samples.changed.length ? <details className="mt-2 text-xs"><summary className="min-h-11 cursor-pointer py-2">{t("refCat.imp.changedSamples")}</summary><ul className="space-y-1">{d.samples.changed.map((s) => <li key={s.code}><bdi className="font-mono">{s.code}</bdi>: {(s.fields ?? []).map((x) => `${x.field}: ${String(x.from ?? "")} → ${String(x.to ?? "")}`).join("; ")}</li>)}</ul></details> : null}
                {d.samples.added.length ? <details className="mt-1 text-xs"><summary className="min-h-11 cursor-pointer py-2">{t("refCat.imp.addedSamples")}</summary><ul>{d.samples.added.map((s) => <li key={s.code}><bdi className="font-mono">{s.code}</bdi> {s.name}</li>)}</ul></details> : null}
                {d.samples.withdrawn.length ? <details className="mt-1 text-xs"><summary className="min-h-11 cursor-pointer py-2">{t("refCat.imp.withdrawnSamples")}</summary><ul>{d.samples.withdrawn.map((s) => <li key={s.code}><bdi className="font-mono">{s.code}</bdi> {s.name}</li>)}</ul></details> : null}
                <Button variant="outline" size="sm" onClick={() => void diffCsv(id).then((x) => download(`import-${id.slice(0, 12)}-diff.csv`, x))} data-testid="diff-csv">{t("refCat.imp.diffCsv")}</Button>
              </section>
            ) : null}
            {a.awaitingOther ? <p className="rounded border bg-info-soft p-2 text-sm" data-testid="awaiting-other">{t("refCat.imp.awaitingOther")}</p> : null}
            {a.awaitingYou ? <p className="rounded border bg-warning-soft p-2 text-sm" role="status" data-testid="awaiting-you">{t("refCat.imp.awaitingYou")}</p> : null}
            {err ? <p role="alert" className="text-sm text-destructive" data-testid="import-error">{err}</p> : null}
            {a.submit && i.warningCount > 0 ? <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} data-testid="ack-warnings" />{t("refCat.imp.ack", { count: i.warningCount })}</label> : null}
            {a.approve ? <div><Label htmlFor="imp-note">{t("refCat.imp.decisionNote")}</Label><Textarea id="imp-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} data-testid="decision-note" /></div> : null}
            <div className="flex flex-wrap justify-end gap-2">
              {a.rediff && i.rowCount > 0 ? <Button variant="ghost" onClick={() => run("rediff")} disabled={act.isPending} data-testid="rediff">{t("refCat.imp.rediff")}</Button> : null}
              {a.cancel ? <Button variant="outline" onClick={() => run("cancel")} disabled={act.isPending} data-testid="cancel-import">{t("refCat.imp.cancel")}</Button> : null}
              {a.submit ? <Button onClick={() => run("submit", { acknowledgeWarnings: ack })} disabled={act.isPending || (i.warningCount > 0 && !ack)} data-testid="submit-import">{t("refCat.imp.submit")}</Button> : null}
              {a.approve ? <><Button variant="outline" onClick={() => run("reject", { note })} disabled={act.isPending || note.trim().length < 3} data-testid="reject-import">{t("refCat.imp.reject")}</Button><Button onClick={() => run("approve", { note: note.trim() || undefined })} disabled={act.isPending} data-testid="approve-import">{t("refCat.imp.approve")}</Button></> : null}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ImportsTab({ c, caps }: { c: CatalogueInfo; caps: Overview["capabilities"] }) {
  const { t } = useTranslation(); const errText = useErrText();
  const q = useImports(c.kind); const restore = useRestore();
  const [openNew, setOpenNew] = useState(false); const [openId, setOpenId] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const rows = q.data?.items ?? [];
  return (
    <section aria-label={t("refCat.tabs.imports")} data-testid="imports-tab">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="max-w-2xl text-sm text-muted-foreground">{t("refCat.imp.rule")}</p>
        {caps.canImport ? <Button onClick={() => setOpenNew(true)} data-testid="new-import">{t("refCat.new.button")}</Button> : <p className="text-xs text-muted-foreground" data-testid="import-read-only">{t("refCat.imp.readOnly")}</p>}</div>
      {err ? <p role="alert" className="mb-2 text-sm text-destructive">{err}</p> : null}
      {q.isLoading ? <CardSkeleton rows={1} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : rows.length === 0 ? <EmptyState title={t("refCat.imp.none")} hint={t(`refCat.empty.${c.kind}.hint`)} /> : (
        <div className="overflow-x-auto rounded-lg border" tabIndex={0}><table className="w-full min-w-[760px] text-sm" data-testid="imports-table">
          <thead className="bg-muted/60"><tr>{["status", "source", "asOf", "rows", "maker", "snapshot", "actions"].map((k) => <th key={k} scope="col" className="px-2 py-2 text-start font-semibold">{t(`refCat.imp.col.${k}`)}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-t" data-testid={`import-${r.id}`}>
              <td className="px-2 py-1.5"><StatusChip tone={statusTone(r.status)}>{t(`refCat.imp.status.${r.status}`)}</StatusChip></td><td className="px-2 py-1.5">{r.sourceName}</td><td className="px-2 py-1.5" dir="ltr">{r.sourceAsOf}</td>
              <td className="px-2 py-1.5" dir="ltr">{r.rowCount}</td><td className="px-2 py-1.5" dir="ltr">{r.createdByEmail ?? r.createdBy}</td><td className="px-2 py-1.5" dir="ltr">{r.appliedSnapshotSeq ?? ""}</td>
              <td className="px-2 py-1.5"><div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={() => setOpenId(r.id)} data-testid={`open-import-${r.id}`}>{t("refCat.imp.open")}</Button>
                {caps.canImport && r.appliedSnapshotSeq && r.appliedSnapshotSeq < c.snapshotSeq ? <Button size="sm" variant="ghost" disabled={restore.isPending} onClick={() => { setErr(null); restore.mutate({ kind: c.kind, toSnapshotSeq: r.appliedSnapshotSeq! }, { onSuccess: (n) => setOpenId(n.id), onError: (e) => setErr(errText(e)) }); }} data-testid={`restore-${r.appliedSnapshotSeq}`}>{t("refCat.imp.restore", { seq: r.appliedSnapshotSeq })}</Button> : null}</div></td>
            </tr>))}</tbody></table></div>
      )}
      {openNew ? <NewImportDialog kind={c.kind} onClose={() => setOpenNew(false)} onCreated={(i) => { setOpenNew(false); setOpenId(i.id); }} /> : null}
      {openId ? <ImportDetail id={openId} caps={caps} onClose={() => setOpenId(null)} /> : null}
    </section>
  );
}

export default function ReferenceCataloguesPage() {
  const { t } = useTranslation(); const [sp, setSp] = useSearchParams(); const q = useOverview();
  const kind: CatalogueKind = parseKind(sp.get("kind")); const tab = sp.get("tab") === "imports" ? "imports" : "items";
  const go = (p: Record<string, string>) => setSp((cur) => { const n = new URLSearchParams(cur); for (const [k, v] of Object.entries(p)) n.set(k, v); return n; }, { replace: true });
  const c = q.data?.catalogues.find((x) => x.kind === kind);
  return (
    <div data-testid="reference-catalogues-page">
      <PageHeader icon={<BookMarked />} title={t("refCat.title")} hint={t("refCat.hint")} badge={<StatusChip tone="neutral" dot={false}><Lock className="h-3 w-3" aria-hidden="true" />{t("refCat.readOnlyForProducts")}</StatusChip>} />
      {q.isLoading ? <CardSkeleton rows={2} /> : q.error || !q.data || !c ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <CatalogueCards data={q.data} kind={kind} onPick={(k) => go({ kind: k })} />
          <div role="tablist" aria-label={t("refCat.tabs.label")} className="mb-4 flex gap-1 border-b">
            {(["items", "imports"] as const).map((k) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => go({ tab: k })} data-testid={`tab-${k}`} className={`min-h-11 px-4 text-sm ${tab === k ? "border-b-2 border-primary font-semibold" : "text-muted-foreground"}`}>{t(`refCat.tabs.${k}`)}</button>)}
          </div>
          {tab === "items" ? <ItemsTab key={kind} c={c} notice={q.data.loincNotice} caps={q.data.capabilities} /> : <ImportsTab key={kind} c={c} caps={q.data.capabilities} />}
        </>
      )}
    </div>
  );
}
