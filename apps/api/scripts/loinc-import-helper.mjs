#!/usr/bin/env node
/**
 * LOINC import helper (ADR-063). Turns the LOINC table that YOU downloaded from loinc.org (free account, accept the licence) into the single CSV the Kiorly admin
 * "Reference catalogues" import accepts. It reads local files only, never fetches anything, never ships or commits LOINC data, and never invents a value.
 *
 *   node scripts/loinc-import-helper.mjs --loinc /path/Loinc.csv --out /path/loinc-import.csv [--arabic /path/arJO32LinguisticVariant.csv] [--classes CHEM,HEM/BC,...] [--drop-third-party] [--active-only]
 *
 * What it does
 *   - keeps the lab classes you choose (default: a lab-oriented set, see DEFAULT_CLASSES; pass --classes ALL to keep every class),
 *   - checks every LOINC code's check digit and skips (and reports) bad rows,
 *   - merges an optional LOINC linguistic variant file (for example Arabic, Jordan) as ARABIC_NAME / ARABIC_COMPONENT / ARABIC_SYSTEM and tags it ARABIC_SOURCE,
 *   - keeps EXTERNAL_COPYRIGHT_NOTICE with the row (the licence requires it to be shown); --drop-third-party removes those rows instead,
 *   - writes UTF-8 CSV with the LOINC column names, so the importer maps it by name.
 * Upload the result in the console (Reference catalogues, LOINC, Imports, New import) with the LOINC release number printed in the download and the licence evidence "http://loinc.org/license" plus your download date.
 */
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { once } from "node:events";

export const DEFAULT_CLASSES = ["CHEM", "HEM/BC", "COAG", "MICRO", "SERO", "UA", "DRUG/TOX", "ABXBACT", "BLDBK", "PATH", "CYTO", "MOLPATH", "IMMUNO", "ALLERGY", "SPEC", "FERT", "H&P.LAB"];
const OUT_COLUMNS = ["LOINC_NUM", "COMPONENT", "PROPERTY", "TIME_ASPCT", "SYSTEM", "SCALE_TYP", "METHOD_TYP", "CLASS", "LONG_COMMON_NAME", "SHORTNAME", "EXAMPLE_UCUM_UNITS", "STATUS", "VersionFirstReleased", "VersionLastChanged", "EXTERNAL_COPYRIGHT_NOTICE", "ARABIC_NAME", "ARABIC_COMPONENT", "ARABIC_SYSTEM", "ARABIC_SOURCE"];

/** LOINC mod 10 check digit (the digits before the hyphen: odd positions from the right doubled as one number, plus the even positions). */
export function isValidLoincNum(code) {
  const m = /^(\d{1,7})-(\d)$/.exec(code ?? "");
  if (!m) return false;
  const d = m[1].split("").reverse().map(Number);
  const odd = String(Number(d.filter((_, i) => i % 2 === 0).reverse().join("")) * 2).split("").map(Number);
  const sum = [...odd, ...d.filter((_, i) => i % 2 === 1)].reduce((a, b) => a + b, 0);
  return (10 - (sum % 10)) % 10 === Number(m[2]);
}

/** Streaming RFC 4180 reader: calls onRow(string[]) for every record; memory stays flat for the 100 MB LOINC table. */
export async function readCsv(path, onRow) {
  let row = [], field = "", inQ = false, first = true, pendingQuote = false;
  const stream = createReadStream(path, { encoding: "utf8" });
  const push = () => { row.push(field); field = ""; };
  const end = async () => { push(); if (row.length > 1 || row[0] !== "") await onRow(row); row = []; };
  for await (const chunk of stream) {
    let s = chunk;
    if (first) { first = false; if (s.charCodeAt(0) === 0xfeff) s = s.slice(1); }
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (pendingQuote) { // a quote was the last character of the previous chunk: doubled quote or the end of the quoted value
        pendingQuote = false;
        if (ch === '"') { field += '"'; continue; }
        inQ = false;
      }
      if (inQ) { if (ch === '"') { if (i + 1 === s.length) pendingQuote = true; else if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false; } else field += ch; continue; }
      if (ch === '"' && field === "") inQ = true;
      else if (ch === ",") push();
      else if (ch === "\n") await end();
      else if (ch === "\r") { /* ignore, \n ends the record */ }
      else field += ch;
    }
  }
  if (inQ && !pendingQuote) throw new Error("a quoted value is not closed");
  if (field !== "" || row.length) await end();
}

const q = (v) => { const s = v == null ? "" : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const idx = (header, names) => { const low = header.map((h) => h.trim().toLowerCase()); for (const n of names) { const i = low.indexOf(n.toLowerCase()); if (i >= 0) return i; } return -1; };

export async function run({ loinc, arabic, out, classes = DEFAULT_CLASSES, dropThirdParty = false, activeOnly = false, arabicSource = "LOINC linguistic variant (third-party translation)", log = () => {} }) {
  if (!loinc || !existsSync(loinc)) throw new Error(`LOINC table not found: ${loinc ?? "(--loinc)"}. Download Loinc.csv from loinc.org yourself; this tool never fetches it.`);
  if (!out) throw new Error("--out is required");
  const wantAll = classes.length === 1 && classes[0].toUpperCase() === "ALL"; const keep = new Set(classes.map((c) => c.toUpperCase()));
  // Arabic layer first: LOINC_NUM -> { name, component, system }
  const ar = new Map();
  if (arabic) {
    if (!existsSync(arabic)) throw new Error(`Linguistic variant file not found: ${arabic}`);
    let h = null, ci = -1, ni = -1, comp = -1, sys = -1;
    await readCsv(arabic, (r) => {
      if (!h) { h = r; ci = idx(h, ["LOINC_NUM"]); ni = idx(h, ["LONG_COMMON_NAME", "LinguisticVariantDisplayName", "LINGUISTIC_VARIANT_DISPLAY_NAME"]); comp = idx(h, ["COMPONENT"]); sys = idx(h, ["SYSTEM"]); if (ci < 0 || (ni < 0 && comp < 0)) throw new Error("the linguistic variant file has no LOINC_NUM plus LONG_COMMON_NAME or COMPONENT column"); return; }
      const k = (r[ci] ?? "").trim(); if (!k) return;
      ar.set(k, { name: ni >= 0 ? (r[ni] ?? "").trim() : "", component: comp >= 0 ? (r[comp] ?? "").trim() : "", system: sys >= 0 ? (r[sys] ?? "").trim() : "" });
    });
    log(`linguistic layer: ${ar.size} codes`);
  }
  const w = createWriteStream(out, { encoding: "utf8" });
  const write = async (line) => { if (!w.write(line)) await once(w, "drain"); };
  await write(OUT_COLUMNS.join(",") + "\r\n");
  const stats = { read: 0, written: 0, skippedClass: 0, badCheckDigit: 0, missingName: 0, thirdParty: 0, droppedThirdParty: 0, notActive: 0, withArabic: 0 };
  const bad = []; let h = null, ix = null;
  await readCsv(loinc, async (r) => {
    if (!h) {
      h = r; const f = (n, alt = []) => idx(h, [n, ...alt]);
      ix = { num: f("LOINC_NUM"), comp: f("COMPONENT"), prop: f("PROPERTY"), time: f("TIME_ASPCT"), sys: f("SYSTEM"), scale: f("SCALE_TYP"), method: f("METHOD_TYP"), cls: f("CLASS"), lcn: f("LONG_COMMON_NAME"), short: f("SHORTNAME"), ucum: f("EXAMPLE_UCUM_UNITS"), status: f("STATUS"), v1: f("VersionFirstReleased"), v2: f("VersionLastChanged"), ext: f("EXTERNAL_COPYRIGHT_NOTICE") };
      if (ix.num < 0 || ix.lcn < 0) throw new Error("this does not look like the LOINC table: LOINC_NUM or LONG_COMMON_NAME is missing");
      return;
    }
    stats.read++;
    const get = (i) => (i >= 0 ? (r[i] ?? "").trim() : "");
    const code = get(ix.num), cls = get(ix.cls).toUpperCase();
    if (!wantAll && !keep.has(cls) && ![...keep].some((k) => k.endsWith(".") && cls.startsWith(k))) { stats.skippedClass++; return; }
    if (!isValidLoincNum(code)) { stats.badCheckDigit++; if (bad.length < 20) bad.push(code); return; }
    const name = get(ix.lcn); if (!name) { stats.missingName++; return; }
    const status = get(ix.status).toUpperCase(); if (activeOnly && status !== "ACTIVE") { stats.notActive++; return; }
    const ext = get(ix.ext); if (ext) { stats.thirdParty++; if (dropThirdParty) { stats.droppedThirdParty++; return; } }
    const a = ar.get(code); if (a?.name || a?.component) stats.withArabic++;
    const row = [code, get(ix.comp), get(ix.prop), get(ix.time), get(ix.sys), get(ix.scale), get(ix.method), get(ix.cls), name, get(ix.short), get(ix.ucum), status, get(ix.v1), get(ix.v2), ext, a?.name ?? "", a?.component ?? "", a?.system ?? "", a && (a.name || a.component) ? arabicSource : ""];
    await write(row.map(q).join(",") + "\r\n"); stats.written++;
  });
  w.end(); await once(w, "finish");
  stats.badCodesSample = bad;
  return stats;
}

function parseArgs(argv) {
  const o = { classes: DEFAULT_CLASSES }; const need = (i) => { if (i + 1 >= argv.length) throw new Error(`${argv[i]} needs a value`); return argv[i + 1]; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--loinc") o.loinc = need(i++); else if (a === "--out") o.out = need(i++); else if (a === "--arabic") o.arabic = need(i++); else if (a === "--classes") o.classes = need(i++).split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--drop-third-party") o.dropThirdParty = true; else if (a === "--active-only") o.activeOnly = true; else if (a === "--arabic-source") o.arabicSource = need(i++);
    else if (a === "--help" || a === "-h") o.help = true; else throw new Error(`unknown option ${a}`);
  }
  return o;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const o = parseArgs(process.argv.slice(2));
    if (o.help || !o.loinc) { console.error("usage: node scripts/loinc-import-helper.mjs --loinc Loinc.csv --out loinc-import.csv [--arabic arJO32LinguisticVariant.csv] [--classes CHEM,HEM/BC|ALL] [--drop-third-party] [--active-only]"); process.exit(o.help ? 0 : 2); }
    const s = await run({ ...o, log: (m) => console.error(m) });
    console.error(JSON.stringify(s, null, 2));
    console.error("Next: upload the file in the Kiorly admin (Reference catalogues, LOINC, Imports). Enter the LOINC release number and the licence evidence http://loinc.org/license with your download date. Never commit the downloaded or the generated file.");
  } catch (e) { console.error(`error: ${e.message}`); process.exit(1); }
}
