import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
type Verb = <D>(p: string, o?: { body?: unknown }) => R<D>;
const raw = api as unknown as { GET: Verb; POST: Verb; PUT: Verb; DELETE: Verb };
const BASE = "/api/v1/professional";

export interface Task { id: string; kind: string; severity: "INFO" | "WARNING" | "URGENT"; product: string; titleEn?: string; titleAr?: string; read?: boolean; orgNameEn: string | null; orgNameAr: string | null; dueAt: string | null; link: string | null }
export interface Entry { id: string; source: string; category: string; state: string; startsAt: string; endsAt: string; privateTitle?: string | null }
export interface Total { currency: string; outstandingMinor: number; settledMinor: number }
export interface Affiliation { id: string; status: string; validTo: string | null; facilityId: string; facilityNameEn: string | null; facilityNameAr: string | null; privileges: Array<{ id: string; procedureId: string; status: string; validTo: string | null; nameEn?: string | null; nameAr?: string | null; usable?: boolean }> }
export interface Home {
  profile: { id: string; nameEn: string; nameAr: string; specialty: string; status: string; licenceNumber: string; licenceValidTo: string | null };
  affiliations: Affiliation[]; upcoming: Entry[]; tasks: Task[]; finance: { totals: Total[] };
  organizations: Array<{ orgRef: string; nameEn: string | null; nameAr: string | null }>;
}
export interface Segment { from: string; to: string; status: "AVAILABLE" | "BUSY" | "TENTATIVELY_HELD" | "UNKNOWN" | "UNAVAILABLE" }
export interface WorkingHour { facilityId?: string | null; weekday: number; startMinute: number; endMinute: number; timezone: string }
export interface CalendarData { availability: Segment[]; entries: Entry[]; hours: WorkingHour[]; conflicts: Array<{ a: Entry; b: Entry }> }
export interface Surgeon {
  sites: Array<Affiliation & { hours?: WorkingHour[] }>;
  cases: Array<{ id: string; patientDisplayRef: string | null; procedureId: string | null; procedureNameEn: string | null; procedureNameAr: string | null; facilityNameEn: string | null; facilityNameAr: string | null; journeyStatus: string; medicalReadiness: string; next: string | null }>;
  surgeries: Entry[];
  profile: { nameEn: string; nameAr: string; specialty: string; status: string; licenceValidTo: string | null };
  expiring: Array<{ id: string; kind: string; orgNameEn: string | null; orgNameAr: string | null; dueAt: string }>;
  quotations: Array<{ quotationId: string; caseId: string; status: string; validUntil: string | null; approvedByMe: boolean }>;
  disputes: Array<{ id: string; caseId: string; kind: string; state: string; reviewDueAt: string }>;
  earnings: Total[];
}
export interface Finance { totals: Total[]; entries: Array<{ id: string; orgRef?: string; kind: string; amountMinor: number; currency: string; status: string; occurredAt: string }> }
export interface ProfileSettings { published: boolean; bioEn: string | null; bioAr: string | null; languages: string[]; showAffiliations: boolean }
export interface OrgHome {
  facility: { nameEn: string; nameAr: string; status: string; licenceValidTo: string | null } | null;
  branches: Array<{ id: string; nameEn: string; nameAr: string }>;
  practitioners: Array<{ affiliationId: string; status: string; practitionerId: string; nameEn: string | null; nameAr: string | null; specialty: string | null }>;
  upcoming: Array<{ practitionerId: string; category: string; state: string; startsAt: string; endsAt: string }>;
  exceptions: Array<{ kind: string; practitionerId: string | null; at: string | null }>;
}
export interface PublicProfile {
  id: string; nameEn: string; nameAr: string; specialty: string; bioEn: string | null; bioAr: string | null; languages: string[];
  locations: Array<{ facilityId: string; nameEn: string; nameAr: string; procedures: Array<{ procedureId: string; nameEn: string; nameAr: string }> }>;
  offers: Array<{ providerId: string; nameEn: string | null; nameAr: string | null; area: string | null; feeMinor: number | null; currency: string }>;
  reviews: { count: number; average: number | null; sources: Array<{ providerId: string; nameEn: string | null; nameAr: string | null; count: number; average: number | null }>; recent: Array<{ rating: number; text: string; author: string | null; createdAt: string; reply: string | null }> };
}

const useGet = <D,>(key: unknown[], path: string, enabled = true) => useQuery({ queryKey: ["pro", ...key], enabled, retry: false, queryFn: () => unwrap(raw.GET<D>(`${BASE}${path}`)) });

export const useProHome = () => useGet<Home>(["home"], "/me/home");
export const useProCalendar = (from: string, to: string) => useGet<CalendarData>(["calendar", from, to], `/me/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
export const useSurgeon = () => useGet<Surgeon>(["surgeon"], "/me/surgeon");
export const useProFinance = () => useGet<Finance>(["finance"], "/me/finance");
export const useProProfile = () => useGet<{ practitionerId: string; verified: boolean; profile: ProfileSettings | null }>(["profile"], "/me/profile");
export const useOrgHome = (ref: string) => useGet<OrgHome>(["org", ref], `/organizations/${encodeURIComponent(ref)}`, !!ref);
export const useOrgFinance = (ref: string) => useGet<Finance>(["org-finance", ref], `/organizations/${encodeURIComponent(ref)}/finance`, !!ref);
export const usePublicProfile = (id: string) => useGet<PublicProfile>(["public", id], `/public/practitioners/${encodeURIComponent(id)}`, !!id);
export const useDirectory = (q: string) => useGet<{ results: Array<{ id: string; nameEn: string; nameAr: string; specialty: string }> }>(["directory", q], `/public/practitioners?market=EG${q ? `&q=${encodeURIComponent(q)}` : ""}`);

export interface Role { mode: string; ref: string | null; nameEn: string | null; nameAr: string | null; path: string }
export interface Membership { id: string; type: string; nameEn: string | null; nameAr: string | null; status: string; agreementRef: string | null; validTo: string | null }
export interface ExternalCalendar { id: string; label: string; status: string; lastSyncAt: string | null }
export interface FacilityRules {
  hours: Array<{ weekday: number; startMinute: number; endMinute: number; timezone: string }>;
  resources: Array<{ resourceKey: string; capacity: number }>;
  onCall: { maxMinutesPer7d: number; restAfterMinutes: number } | null;
}
type Named = { nameEn: string | null; nameAr: string | null };
export interface LegalHome {
  organization: { legalName: string; legalNameAr: string; status: string; classifications: string[]; registrationAuthority: string; registrationNumber: string };
  legalRegistrations: Array<{ authority: string; scheme: string; value: string; status: string }>;
  facilities: Array<Named & { id: string; status: string }>;
  branches: Array<Named & { id: string; status: string }>;
  subscriptions: Array<{ product: string; status: string; validTo: string | null }>;
  products: string[];
  integrations: Array<{ product: string; kind: string; status: string; lastSyncAt: string | null }>;
  members: Array<Named & { relationshipId: string; account: string | null; role: string; permissions: string[]; status: string }> | null;
  affiliations: Array<Named & { practitionerId: string; facilityId: string; status: string }>;
  partners: Array<Named & { type: string; id: string; status: string }>;
  contracts: Array<{ kind: string; reference: string; status: string; validTo: string | null }> | null;
  credentials: Array<{ type: string; issuer: string; status: string; expiresAt: string | null }>;
  finance: Array<{ facilityId: string; totals: Total[] }> | null;
  consolidated: Total[] | null;
  consolidatedMembers?: Array<{ kind: string; id: string; nameEn: string | null; nameAr: string | null; totals: Total[] }> | null;
  consolidatedSources?: string[] | null;
  exceptions: Array<{ kind: string; ref: string; status: string; at: string | null }>;
}

export const useRoles = () => useGet<{ roles: Role[] }>(["roles"], "/me/roles");
export const useMemberships = () => useGet<{ memberships: Membership[] }>(["memberships"], "/me/memberships");
export const useNotifications = () => useGet<{ unread: number; items: Task[] }>(["notifications"], "/me/notifications");
export const useExternalCalendars = () => useGet<{ calendars: ExternalCalendar[] }>(["external"], "/me/external-calendars");
export const useLegalHome = (id: string) => useGet<LegalHome>(["legal", id], `/organizations/legal/${encodeURIComponent(id)}`, !!id);
export const useFacilityRules = (ref: string) => useGet<FacilityRules>(["rules", ref], `/organizations/${encodeURIComponent(ref)}/scheduling`, !!ref);

export interface ReceivedReview { id: string; overall: number; comment: string | null; author: string; createdAt: string; reply: { text: string; at: string | null } | null }
export const useReceivedReviews = (type: string, ref: string) => useGet<{ items: ReceivedReview[] }>(["reviews", type, ref], `/organizations/reviews/${type}/${encodeURIComponent(ref)}`, !!ref);

export function useProActions() {
  const qc = useQueryClient();
  const done = { onSuccess: () => void qc.invalidateQueries({ queryKey: ["pro"] }) };
  return {
    addBlock: useMutation({ mutationFn: (body: { startsAt: string; endsAt: string; title?: string }) => unwrap(raw.POST(`${BASE}/me/calendar/blocks`, { body })), ...done }),
    removeBlock: useMutation({ mutationFn: (id: string) => unwrap(raw.DELETE(`${BASE}/me/calendar/blocks/${encodeURIComponent(id)}`)), ...done }),
    saveHours: useMutation({ mutationFn: (hours: WorkingHour[]) => unwrap(raw.PUT(`${BASE}/me/calendar/hours`, { body: { hours } })), ...done }),
    markRead: useMutation({ mutationFn: (ids: string[]) => unwrap(raw.POST(`${BASE}/me/notifications/read`, { body: { ids } })), ...done }),
    connectCalendar: useMutation({ mutationFn: (label: string) => unwrap(raw.POST(`${BASE}/me/external-calendars`, { body: { label } })), ...done }),
    syncCalendar: useMutation({ mutationFn: (id: string) => unwrap(raw.POST(`${BASE}/me/external-calendars/${encodeURIComponent(id)}/sync`)), ...done }),
    disconnectCalendar: useMutation({ mutationFn: (id: string) => unwrap(raw.DELETE(`${BASE}/me/external-calendars/${encodeURIComponent(id)}`)), ...done }),
    saveRules: useMutation({ mutationFn: ({ ref, ...body }: { ref: string } & Partial<FacilityRules>) => unwrap(raw.PUT(`${BASE}/organizations/${encodeURIComponent(ref)}/scheduling`, { body: { ...body, onCall: body.onCall ?? undefined } })), ...done }),
    replyReview: useMutation({ mutationFn: ({ type, ref, id, text }: { type: string; ref: string; id: string; text: string }) => unwrap(raw.PUT(`${BASE}/organizations/reviews/${type}/${encodeURIComponent(ref)}/${encodeURIComponent(id)}/reply`, { body: { text } })), ...done }),
    saveProfile: useMutation({ mutationFn: (body: Partial<{ [K in keyof ProfileSettings]: NonNullable<ProfileSettings[K]> }>) => unwrap(raw.PUT(`${BASE}/me/profile`, { body })), ...done }),
  };
}
