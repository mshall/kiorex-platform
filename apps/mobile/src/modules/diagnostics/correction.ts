// Lab corrections in the Diagnostic Wallet (G-XP-02 / G-P0-01, Kiorex side). When a lab corrects a report, the newer version becomes current and the
// older one is kept as history with verifyStatus SUPERSEDED: it is never shown as current, never shared and never trended. Pure helpers, unit tested.
export type WalletState = "withdrawn" | "superseded" | "corrected" | "verified" | "unverified";
export function walletState(r: { withdrawn?: boolean; verifyStatus?: string | null; reportVersion?: number | null }): WalletState {
  if (r.withdrawn || r.verifyStatus === "WITHDRAWN") return "withdrawn";
  if (r.verifyStatus === "SUPERSEDED") return "superseded";
  if (r.verifyStatus === "VERIFIED") return (r.reportVersion ?? 1) > 1 ? "corrected" : "verified";
  return "unverified";
}
export const walletTone = (s: WalletState): "danger" | "muted" | "ocean" | "success" | "warning" => ({ withdrawn: "danger", superseded: "muted", corrected: "ocean", verified: "success", unverified: "warning" } as const)[s];
/** The label key under `dx.wallet` for a state (existing keys for the original three). */
export const walletLabelKey = (s: WalletState) => (s === "withdrawn" ? "dx.wallet.withdrawn" : s === "verified" ? "dx.wallet.verified" : s === "unverified" ? "dx.wallet.unverified" : `dx.wallet.correction.${s}`);
/** Current reports first; history (superseded) at the end, newest first within each group. */
export function sortCurrentFirst<T extends { verifyStatus?: string | null; collectedAt?: string | null; signedAt?: string | null }>(items: T[]): T[] {
  const at = (x: T) => x.collectedAt ?? x.signedAt ?? "";
  return [...items].sort((a, b) => Number(a.verifyStatus === "SUPERSEDED") - Number(b.verifyStatus === "SUPERSEDED") || at(b).localeCompare(at(a)));
}
/** A superseded report is history: no sharing. */
export const shareable = (r: { kind: string; withdrawn?: boolean; verifyStatus?: string | null }) => r.kind === "LAB_STRUCTURED" && !r.withdrawn && r.verifyStatus !== "SUPERSEDED";
