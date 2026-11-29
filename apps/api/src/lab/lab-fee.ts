import { orderFeeMinor } from '../commissions/commissions-public';

/** Where a lab order came from. Only a booking found and made on the Kiorex marketplace carries the marketplace commission (ADR-102). */
export type LabOrigin = 'MARKETPLACE' | 'STOREFRONT' | 'STANDALONE';
export const LAB_ORIGINS: readonly LabOrigin[] = ['MARKETPLACE', 'STOREFRONT', 'STANDALONE'];
export const isLabOrigin = (v: unknown): v is LabOrigin => (LAB_ORIGINS as readonly unknown[]).includes(v);

/** Fee on the test subtotal (never on the home-collection fee). An unknown origin is treated as exempt: fail safe, never charge a commission by guess. */
export function labFeeMinor(b: { origin: string; subtotalMinor: number; rateSnapshot: unknown; takeRateBps: number }): number {
  if (b.origin !== 'MARKETPLACE') return 0;
  return orderFeeMinor(b.subtotalMinor, b.rateSnapshot as never, b.takeRateBps);
}

/** Settlement statement lines for one released lab booking: what the patient paid, what the lab is owed, what Kiorex keeps. Reference-lab work is a line without an invented amount. */
export interface LabSettlementLine { kind: 'TESTS' | 'HOME_COLLECTION_FEE' | 'MARKETPLACE_FEE' | 'REFERENCE_LAB' | 'REFUND'; amountMinor: number | null; note?: string }
export function labSettlementLines(b: { subtotalMinor: number; collectionFeeMinor: number; platformFeeMinor: number; origin: string; status: string; performingLabId?: string | null; labId: string; refundedMinor?: number }): LabSettlementLine[] {
  const out: LabSettlementLine[] = [{ kind: 'TESTS', amountMinor: b.subtotalMinor }];
  if (b.collectionFeeMinor > 0) out.push({ kind: 'HOME_COLLECTION_FEE', amountMinor: b.collectionFeeMinor });
  if (b.platformFeeMinor > 0) out.push({ kind: 'MARKETPLACE_FEE', amountMinor: -b.platformFeeMinor, note: b.origin });
  if (b.performingLabId && b.performingLabId !== b.labId) out.push({ kind: 'REFERENCE_LAB', amountMinor: null, note: `performed by ${b.performingLabId}; the referral price is agreed between the labs and is not set by Kiorex` });
  if (b.refundedMinor) out.push({ kind: 'REFUND', amountMinor: -b.refundedMinor });
  return out;
}
