/**
 * WP6 UX-02 / ADH-01: pure rules for the patient prescription wallet. No React, no I/O.
 * Fail closed: an unknown state is UNKNOWN (neutral wording), never "valid". A "good" tone needs an ELIGIBLE state AND an overall GREEN verdict
 * from the WP4 verification model. Nothing here says a prescription is government approved or accepted everywhere.
 * OFF unless VITE_RX_WALLET_V2=true. Evidence: FIXTURE_TESTED.
 */
export const rxWalletEnabled = (env: Record<string, string | undefined> | undefined) => env?.VITE_RX_WALLET_V2 === "true";

export type Verdict = "GREEN" | "AMBER" | "RED" | "UNKNOWN";
export const VERDICT_KEYS = ["authenticity", "cryptographicIntegrity", "certificateValidityAtSigning", "timestampEvidence", "lifecycleStatus", "dispensingEligibility", "regulatoryEligibility", "remainingQuantity"] as const;
export type VerdictKey = (typeof VERDICT_KEYS)[number];
export type Verdicts = Partial<Record<VerdictKey, Verdict | string | null>>;

export const WALLET_STATUSES = ["PENDING_SIGNATURE", "SIGNED", "REQUIRES_AUTHORISATION", "ELIGIBLE", "IN_PROGRESS", "PARTIALLY_DISPENSED", "FULLY_DISPENSED", "EXPIRED", "REVOKED", "REPLACED", "UNKNOWN"] as const;
export type WalletStatus = (typeof WALLET_STATUSES)[number];
export type Tone = "good" | "attention" | "bad" | "neutral";

export interface WalletRxInput {
  /** The 15-state status from erx-core (WP2) or the legacy ACTIVE | CANCELLED | SUPERSEDED. Missing = unknown. */
  rxState?: string | null;
  verdicts?: Verdicts | null;
  /** Server flag: the pharmacy or policy asked for something more from the patient or doctor before dispensing. */
  requiresAuthorisation?: boolean | null;
  expiresAt?: string | null;
}

const asVerdict = (v: unknown): Verdict => (v === "GREEN" || v === "AMBER" || v === "RED" ? v : "UNKNOWN");
export const verdictOf = (v: Verdicts | null | undefined, k: VerdictKey): Verdict => asVerdict(v?.[k]);
/** RED beats UNKNOWN beats AMBER beats GREEN; no verdicts at all is UNKNOWN. Same ordering as the WP4 gateway. */
export function overallVerdict(v: Verdicts | null | undefined): Verdict {
  const all = VERDICT_KEYS.map((k) => verdictOf(v, k));
  if (all.includes("RED")) return "RED";
  if (all.includes("UNKNOWN")) return "UNKNOWN";
  if (all.includes("AMBER")) return "AMBER";
  return "GREEN";
}

export function walletStatus(i: WalletRxInput, now: Date = new Date()): WalletStatus {
  const s = (i.rxState ?? "").toUpperCase();
  if (s === "REVOKED" || s === "CANCELLED" || s === "REJECTED") return "REVOKED";
  if (s === "SUPERSEDED") return "REPLACED";
  if (s === "FULLY_DISPENSED") return "FULLY_DISPENSED";
  if (s === "EXPIRED") return "EXPIRED";
  if (i.expiresAt && Number.isFinite(Date.parse(i.expiresAt)) && Date.parse(i.expiresAt) <= now.getTime()) return "EXPIRED";
  if (s === "PARTIALLY_DISPENSED") return "PARTIALLY_DISPENSED";
  if (s === "DISPENSING_IN_PROGRESS") return "IN_PROGRESS";
  if (["DRAFT", "CLINICAL_REVIEW_REQUIRED", "READY_FOR_SIGNATURE", "SIGNATURE_PENDING", "SIGNATURE_FAILED"].includes(s)) return "PENDING_SIGNATURE";
  if (s === "SIGNED" || s === "ISSUED" || s === "ACTIVE") {
    if (i.requiresAuthorisation || verdictOf(i.verdicts, "regulatoryEligibility") === "AMBER") return "REQUIRES_AUTHORISATION";
    // ELIGIBLE is said only when every one of the eight verdicts is GREEN: one unknown keeps the plain "signed" wording
    if (overallVerdict(i.verdicts) === "GREEN") return "ELIGIBLE";
    return "SIGNED";
  }
  return "UNKNOWN";
}

/** The colour of a status. Good only for ELIGIBLE with every verdict GREEN. Any unknown verdict keeps it neutral. */
export function statusTone(status: WalletStatus, verdicts?: Verdicts | null): Tone {
  switch (status) {
    case "ELIGIBLE": return overallVerdict(verdicts) === "GREEN" ? "good" : "neutral";
    case "FULLY_DISPENSED": return "neutral";
    case "REQUIRES_AUTHORISATION": case "PARTIALLY_DISPENSED": case "IN_PROGRESS": case "PENDING_SIGNATURE": case "EXPIRED": return "attention";
    case "REVOKED": case "REPLACED": return "bad";
    default: return "neutral";
  }
}

export const isActiveStatus = (s: WalletStatus) => ["PENDING_SIGNATURE", "SIGNED", "REQUIRES_AUTHORISATION", "ELIGIBLE", "IN_PROGRESS", "PARTIALLY_DISPENSED"].includes(s);
/** The QR, share and pharmacy actions are only meaningful for a prescription that can still be used. */
export const canUse = (s: WalletStatus) => ["SIGNED", "REQUIRES_AUTHORISATION", "ELIGIBLE", "PARTIALLY_DISPENSED"].includes(s);
export function splitWallet<T extends { status: WalletStatus }>(rows: T[]): { all: T[]; active: T[]; history: T[] } {
  return { all: rows, active: rows.filter((r) => isActiveStatus(r.status)), history: rows.filter((r) => !isActiveStatus(r.status)) };
}

/** Refill: only when the server says it is allowed. Never automatic, never inferred from dates here. */
export function refillState(i: { status: WalletStatus; refillAllowed?: boolean | null; refillsRemaining?: number | null }): "REQUESTABLE" | "NOT_AVAILABLE" | "UNKNOWN" {
  if (i.refillAllowed === undefined || i.refillAllowed === null) return "UNKNOWN";
  if (!i.refillAllowed || !(i.refillsRemaining && i.refillsRemaining > 0)) return "NOT_AVAILABLE";
  return i.status === "REVOKED" || i.status === "REPLACED" || i.status === "EXPIRED" || i.status === "UNKNOWN" || i.status === "PENDING_SIGNATURE" ? "NOT_AVAILABLE" : "REQUESTABLE";
}

/* ---------- four medication sources, never mixed ---------- */
export const HISTORY_SOURCES = ["PRESCRIBED", "DISPENSED", "PATIENT_REPORTED", "CLINICIAN_CONFIRMED"] as const;
export type HistorySource = (typeof HISTORY_SOURCES)[number];
export interface MedicationHistoryEntry { id: string; source: HistorySource | string; name: string; detail?: string | null; at?: string | null }
/** One list per source. An entry with an unrecognised source goes to `unclassified`, never into one of the four. Nothing is merged or de-duplicated across sources. */
export function groupBySource(entries: MedicationHistoryEntry[]): { bySource: Record<HistorySource, MedicationHistoryEntry[]>; unclassified: MedicationHistoryEntry[] } {
  const bySource = { PRESCRIBED: [], DISPENSED: [], PATIENT_REPORTED: [], CLINICIAN_CONFIRMED: [] } as Record<HistorySource, MedicationHistoryEntry[]>;
  const unclassified: MedicationHistoryEntry[] = [];
  for (const e of entries) {
    if ((HISTORY_SOURCES as readonly string[]).includes(e.source)) bySource[e.source as HistorySource].push(e);
    else unclassified.push(e);
  }
  return { bySource, unclassified };
}

/* ---------- privacy-preserving pharmacy availability ---------- */
export type Availability = "AVAILABLE" | "PARTIAL" | "UNAVAILABLE" | "UNKNOWN";
export interface PharmacyAvailabilityView { id: string; name: string; availability: Availability; pickup: boolean; delivery: boolean }
/** Only the closed availability answer crosses into the screen: no stock counts, prices, batch or other patients' orders, even if the server sent them. */
export function toAvailabilityView(p: { id: string; name: string; availability?: string | null; pickup?: boolean; deliveryEnabled?: boolean }): PharmacyAvailabilityView {
  const a = p.availability;
  const availability: Availability = a === "AVAILABLE" || a === "PARTIAL" || a === "UNAVAILABLE" ? a : "UNKNOWN";
  return { id: p.id, name: p.name, availability, pickup: !!p.pickup, delivery: !!p.deliveryEnabled };
}

/** A schedule entry is a reminder of the clinician's own instruction text. It never computes or suggests a dose. */
export interface ScheduleEntry { id: string; medication: string; instruction: string; times: string[] }
