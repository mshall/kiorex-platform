// Imaging (radiology) patient hooks: own referrals from the issuing clinic, the verified-centre marketplace and bookings.
// Routes (kiorex-platform apps/api/src/imaging): GET /me/imaging/referrals, GET /imaging/facilities[/:id/services[/:sid/slots]], POST/GET /imaging/bookings, POST /imaging/bookings/:id/cancel.
// Everything except reading own referrals and bookings is behind the launch-locked flag `kiorex.radiology_bookings`; a 403 FEATURE_DISABLED renders "unavailable".
// Self-booking is blocked for every modality (FD-R03): a booking always needs a referral. No price, payment or commission exists here (FD-R05).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o?: { body?: unknown }): R<D> };

export const IMAGING_FLAG = "kiorex.radiology_bookings";
export type ReferralStatus = "ISSUED" | "CANCELLED" | "SUPERSEDED" | "EXPIRED" | "FULFILLED";
export type ReferralPriority = "ROUTINE" | "URGENT" | "STAT" | string;
export interface ImagingReferral { referralId: string; version: number; modality: string; priority: ReferralPriority; status: ReferralStatus | string; validUntil: string; issuedAt: string; booked: boolean; trustLevel?: string }
export interface ImagingFacility { facilityId: string; name: string; nameAr?: string | null; governorate?: string | null; area?: string | null; modalities: string[]; verified: boolean; referralRequired: boolean }
export interface ImagingService { serviceId: string; facilityId: string; modality: string; code: string; nameEn: string; nameAr: string | null; referralRequired: boolean; selfBooking: boolean }
export interface ImagingSlot { startsAt: string; endsAt: string }
export interface ImagingBooking { id: string; status: string; facilityId: string; serviceId: string; modality: string; referralId: string; referralVersion: number; slotStartsAt: string; slotEndsAt: string; cancelReason: string | null; reportReleased: boolean; createdAt: string }

const BASE = "/api/v1";
export const imagingKeys = { referrals: ["imaging", "referrals"] as const, bookings: ["imaging", "bookings"] as const };

/** A referral can be booked only while ISSUED, not already booked and not past its validity. */
export function referralBookable(r: Pick<ImagingReferral, "status" | "booked" | "validUntil">, now = Date.now()): boolean {
  return r.status === "ISSUED" && !r.booked && Date.parse(r.validUntil) > now;
}
/** The state the patient sees: an ISSUED referral past its date reads as expired even before the server flips it. */
export function referralDisplayState(r: Pick<ImagingReferral, "status" | "validUntil" | "booked">, now = Date.now()): "ISSUED" | "BOOKED" | "CANCELLED" | "SUPERSEDED" | "EXPIRED" | "FULFILLED" {
  if (r.status === "CANCELLED") return "CANCELLED";
  if (r.status === "SUPERSEDED") return "SUPERSEDED";
  if (r.status === "FULFILLED") return "FULFILLED";
  if (r.status === "EXPIRED" || Date.parse(r.validUntil) <= now) return "EXPIRED";
  return r.booked ? "BOOKED" : "ISSUED";
}
export const bookingCancellable = (b: Pick<ImagingBooking, "status" | "slotStartsAt">, now = Date.now()) => (b.status === "CONFIRMED" || b.status === "REQUESTED") && Date.parse(b.slotStartsAt) > now;

export const useImagingReferrals = () => useQuery({ queryKey: imagingKeys.referrals, retry: 0, queryFn: () => send(raw.GET<{ items: ImagingReferral[] }>(`${BASE}/me/imaging/referrals`)) });
export const useImagingBookings = () => useQuery({ queryKey: imagingKeys.bookings, retry: 0, queryFn: () => send(raw.GET<ImagingBooking[]>(`${BASE}/imaging/bookings`)) });
export const useImagingFacilities = (modality?: string, enabled = true) => useQuery({ queryKey: ["imaging", "facilities", modality ?? "all"], enabled, retry: 0, queryFn: () => send(raw.GET<{ items: ImagingFacility[] }>(`${BASE}/imaging/facilities${modality ? `?modality=${encodeURIComponent(modality)}` : ""}`)) });
export const useImagingServices = (facilityId?: string, modality?: string) => useQuery({ queryKey: ["imaging", "services", facilityId, modality], enabled: !!facilityId, retry: 0, queryFn: () => send(raw.GET<{ items: ImagingService[] }>(`${BASE}/imaging/facilities/${encodeURIComponent(facilityId!)}/services${modality ? `?modality=${encodeURIComponent(modality)}` : ""}`)) });
export const useImagingSlots = (facilityId?: string, serviceId?: string) => useQuery({ queryKey: ["imaging", "slots", facilityId, serviceId], enabled: !!facilityId && !!serviceId, retry: 0, queryFn: () => send(raw.GET<{ slots: ImagingSlot[] }>(`${BASE}/imaging/facilities/${encodeURIComponent(facilityId!)}/services/${encodeURIComponent(serviceId!)}/slots`)) });
export function useBookImaging() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: { facilityId: string; serviceId: string; slotStartsAt: string; referralId: string }) => send(raw.POST<ImagingBooking>(`${BASE}/imaging/bookings`, { body: b })), onSuccess: () => { void qc.invalidateQueries({ queryKey: imagingKeys.referrals }); void qc.invalidateQueries({ queryKey: imagingKeys.bookings }); } });
}
export function useCancelImagingBooking() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => send(raw.POST<ImagingBooking>(`${BASE}/imaging/bookings/${encodeURIComponent(id)}/cancel`)), onSuccess: () => { void qc.invalidateQueries({ queryKey: imagingKeys.referrals }); void qc.invalidateQueries({ queryKey: imagingKeys.bookings }); } });
}
