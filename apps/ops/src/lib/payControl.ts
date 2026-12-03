import type { CapabilityGrant, ControlPlaneDoc, Lifecycle, ProviderAccount } from "@/api/payControl";
import { CAPABILITY_LAYERS } from "@/api/payControl";

/**
 * Pure helpers of the Payment Control Center. The console only BUILDS a proposed control-plane document; the API validates it (schema, lifecycle transitions,
 * retirement obligations, eligibility layers), a second super admin approves it, and routing applies it. Nothing here can make an account eligible.
 */

/** Mirrors LIFECYCLE_TRANSITIONS of apps/api/src/pay/orchestration/types.ts, only to offer the moves the API would accept (it re-checks every one). */
export const LIFECYCLE_TRANSITIONS: Record<Lifecycle, readonly Lifecycle[]> = {
  REGISTERED: ["CONFIGURED", "RETIRED"], CONFIGURED: ["SANDBOX_PENDING", "RETIRED"], SANDBOX_PENDING: ["SANDBOX_VERIFIED", "CONFIGURED"], SANDBOX_VERIFIED: ["CERTIFIED", "ACTIVE", "CONFIGURED"],
  CERTIFIED: ["APPROVED", "CONFIGURED"], APPROVED: ["ACTIVE", "DISABLED"], ACTIVE: ["DEGRADED", "SUSPENDED", "DRAINING", "DISABLED"], DEGRADED: ["ACTIVE", "SUSPENDED", "DRAINING", "DISABLED"],
  SUSPENDED: ["ACTIVE", "DRAINING", "DISABLED"], DRAINING: ["DISABLED", "ACTIVE"], DISABLED: ["ACTIVE", "DRAINING", "RETIRED"], RETIRED: [],
};

/** The five operator actions of mandate section 30 and the state each one asks for. */
export const LIFECYCLE_ACTIONS = [
  { action: "activate", to: "ACTIVE" }, { action: "suspend", to: "SUSPENDED" }, { action: "drain", to: "DRAINING" }, { action: "disable", to: "DISABLED" }, { action: "retire", to: "RETIRED" },
] as const satisfies ReadonlyArray<{ action: string; to: Lifecycle }>;
export type LifecycleAction = (typeof LIFECYCLE_ACTIONS)[number]["action"];

/** An action is offered only when the move is allowed from the current state. LIVE activation still needs the API's own checks (certification, approvals). */
export const actionsFor = (from: Lifecycle) => LIFECYCLE_ACTIONS.map((a) => ({ ...a, allowed: LIFECYCLE_TRANSITIONS[from].includes(a.to) }));

/** States that take new payments (ACTIVE, DEGRADED); every other state still services follow-ups or only records history. */
export const takesNewPayments = (s: Lifecycle) => s === "ACTIVE" || s === "DEGRADED";
export const lifecycleTone = (s: Lifecycle): "success" | "warning" | "danger" | "neutral" | "info" =>
  s === "ACTIVE" ? "success" : s === "DEGRADED" || s === "DRAINING" ? "warning" : s === "SUSPENDED" || s === "DISABLED" ? "danger" : s === "RETIRED" ? "neutral" : "info";

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** A copy of the document with ONE account moved to a new lifecycle state (everything else untouched, so the diff shows only that change). */
export function withLifecycle(doc: ControlPlaneDoc, accountId: string, to: Lifecycle, now = new Date()): ControlPlaneDoc {
  const next = clone(doc);
  const a = next.providerAccounts.find((x) => x.id === accountId);
  if (!a) throw new Error(`unknown provider account ${accountId}`);
  a.lifecycle = to;
  if (to === "ACTIVE" && !a.activatedAt) a.activatedAt = now.toISOString();
  if (to === "RETIRED") a.retiredAt = now.toISOString();
  return next;
}

/** A copy with one merchant's link to one account set ACTIVE or SUSPENDED. */
export function withMerchantLink(doc: ControlPlaneDoc, merchantId: string, accountId: string, status: "ACTIVE" | "SUSPENDED"): ControlPlaneDoc {
  const next = clone(doc);
  const m = next.merchants.find((x) => x.id === merchantId); const l = m?.accounts.find((x) => x.providerAccountId === accountId);
  if (!l) throw new Error(`no link ${merchantId} -> ${accountId}`);
  l.status = status; return next;
}

/** A copy with the routing rule order (and optional weights) replaced for one rule. */
export function withRuleOrder(doc: ControlPlaneDoc, ruleId: string, order: string[], weights?: Record<string, number>): ControlPlaneDoc {
  const next = clone(doc);
  const r = next.routing.rules.find((x) => x.id === ruleId);
  if (!r) throw new Error(`unknown routing rule ${ruleId}`);
  r.order = order; if (weights) r.weights = weights; return next;
}
export const move = <T,>(list: readonly T[], i: number, by: -1 | 1): T[] => { const j = i + by; if (j < 0 || j >= list.length) return [...list]; const out = [...list]; [out[i], out[j]] = [out[j]!, out[i]!]; return out; };

/** A capability is usable only when every one of the eight layers holds; productionApproved is not needed outside LIVE (mandate section 11). */
export function grantUsable(g: CapabilityGrant, env: ProviderAccount["environment"]): boolean {
  return CAPABILITY_LAYERS.every((l) => g.layers[l] || (l === "productionApproved" && env !== "LIVE"));
}
export function missingLayers(g: CapabilityGrant, env: ProviderAccount["environment"]): string[] {
  return CAPABILITY_LAYERS.filter((l) => !g.layers[l] && !(l === "productionApproved" && env !== "LIVE"));
}

/** Minor units to a display amount with Western digits in both languages. Digits per ISO 4217 (zero- and three-decimal currencies included). */
const DIGITS: Record<string, number> = { EGP: 2, SAR: 2, AED: 2, QAR: 2, OMR: 3, KWD: 3, BHD: 3, JOD: 3, USD: 2, EUR: 2, GBP: 2, JPY: 0, KRW: 0 };
/** A typed amount ("12.5") to minor units in the currency's own digits; NaN for anything that is not a plain non-negative number. */
export function toMinor(amount: string, currency: string): number {
  if (!/^\d+(\.\d+)?$/.test(amount.trim())) return Number.NaN;
  const d = DIGITS[currency] ?? 2; const [w, f = ""] = amount.trim().split(".");
  if (f.length > d) return Number.NaN;
  return Number(w) * 10 ** d + Number((f + "0".repeat(d)).slice(0, d) || 0);
}
export function money(minor: number | null | undefined, currency: string, lang = "en"): string {
  if (minor == null || !Number.isFinite(minor)) return "-";
  const d = DIGITS[currency] ?? 2;
  const n = new Intl.NumberFormat(lang.startsWith("ar") ? "ar-EG-u-nu-latn" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d }).format(minor / 10 ** d);
  return `${n} ${currency}`;
}

/** Success rate per provider account from the metrics snapshot (last hour): SUCCEEDED / finished; null when nothing finished (never shown as 0 %). */
export function successByAccount(rows: Array<{ providerAccountId: string; state: string; count: number }>): Array<{ id: string; total: number; ok: number; failed: number; unknown: number; rate: number | null }> {
  const m = new Map<string, { total: number; ok: number; failed: number; unknown: number }>();
  for (const r of rows) {
    const e = m.get(r.providerAccountId) ?? { total: 0, ok: 0, failed: 0, unknown: 0 };
    e.total += r.count;
    if (r.state === "SUCCEEDED" || r.state === "AUTHORIZED") e.ok += r.count; else if (r.state === "FAILED" || r.state === "DECLINED") e.failed += r.count; else if (r.state === "UNKNOWN") e.unknown += r.count;
    m.set(r.providerAccountId, e);
  }
  return [...m.entries()].map(([id, e]) => ({ id, ...e, rate: e.ok + e.failed > 0 ? Math.round((e.ok / (e.ok + e.failed)) * 1000) / 10 : null })).sort((a, b) => b.total - a.total);
}

/** A secret reference is shown as its NAME; anything that does not look like a reference is masked so a mistaken value can never be printed. */
export const safeRef = (ref: string): string => (/^(secret:\/|env:[A-Z0-9_]+$)/.test(ref) ? ref : "••••");
