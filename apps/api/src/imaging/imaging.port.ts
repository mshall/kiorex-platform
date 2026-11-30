import type { MarketplaceSwitches, Modality } from './imaging-core';

/**
 * Port to the radiology product (kiorly-radiology API). Only a MOCKED adapter exists (R-P0-10): no real Kiorly Radiology endpoint, key or partner registration
 * is wired and nothing leaves this process. A real adapter replaces `MockImagingAdapter` behind the IMAGING_PORT token without touching the service.
 */
export interface ImagingFacilityFacts {
  facilityId: string; name: string; nameAr?: string; governorate?: string; area?: string;
  licenceNo?: string; licenceValidUntil?: string; radiationLicenceNo?: string; radiationLicenceValidUntil?: string;
  modalities: Modality[];
}
export interface ImagingServiceFacts {
  serviceId: string; facilityId: string; modality: Modality; code: string; nameEn: string; nameAr?: string; priceMinor?: number; currency?: string;
  /** The four switches the centre's radiology product reports (organisation, branch, department, service). Most restrictive wins on Kiorex. */
  switches: MarketplaceSwitches;
}
export interface ImagingBookRequest {
  sourceRef: string; facilityId: string; serviceId: string; slotStartsAt: string;
  patient: { externalId: string };
  /** Required: self-booking is blocked for every modality (FD-R03). The centre verifies it again. */
  referral: { referralId: string; version: number; digestSha256: string };
}
export interface ImagingPort {
  facilities(): Promise<ImagingFacilityFacts[]>;
  services(facilityId: string): Promise<ImagingServiceFacts[]>;
  slots(facilityId: string, serviceId: string, from: string, to: string): Promise<{ startsAt: string; endsAt: string }[]>;
  /** Idempotent on `sourceRef`. A refusal is a thrown ImagingPortError, never a status. */
  book(req: ImagingBookRequest): Promise<{ bookingRef: string; status: 'CONFIRMED' | 'REQUESTED'; created: boolean }>;
  cancel(sourceRef: string): Promise<{ status: 'CANCELLED' }>;
  /** Hands the issuer's referral lifecycle event to the centre that holds the booking (best effort per centre). */
  relayReferralEvent(envelope: Record<string, unknown>): Promise<{ duplicate: boolean }>;
}
export const IMAGING_PORT = Symbol('IMAGING_PORT');

export class ImagingPortError extends Error {
  constructor(readonly code: string, readonly transient = false) { super(code); }
}
