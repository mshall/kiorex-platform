// Diagnostics programme (ADR-100..104) patient hooks over /api/v1/lab/compare, /me/wallet/*, /me/lab-orders and the public share link. Own data only; every route is behind a default-OFF flag, so a 403 FEATURE_DISABLED renders the "unavailable" state.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toApiError } from "./errors";
import { useAuth } from "@/auth/AuthProvider";

export type VerifyStatus = "VERIFIED" | "UNVERIFIED" | "WITHDRAWN" | null;
export interface WalletItem { id: string; kind: "LAB_STRUCTURED" | "LAB_RESULT" | "UPLOAD"; title: string | null; source: "LAB" | "PATIENT"; verifyStatus: VerifyStatus; withdrawn: boolean; withdrawnReason: string | null; reportVersion: number | null; performingLab: { labId: string; name: string; branch?: string } | null; collectedAt: string | null; signedAt: string | null; itemCount: number | null; dependantId: string | null; hasFile: boolean; createdAt: string }
export interface WalletResult { analyteName: string; value: number | string; unit?: string; refLow?: number | null; refHigh?: number | null; refText?: string; flag?: string; method?: string; performingLab: { name: string; branch?: string }; collectedAt?: string; normalised?: { value: number; unit: string } }
export interface WalletReport extends WalletItem { results: WalletResult[]; verification: { status: VerifyStatus; verifyRef: string | null; integrityOnly: true; note: string }; ocr?: { enabled: false; notProof: true } }
export interface TrendPoint { recordId: string; at: string | null; value: number; unit: string; originalValue: number; originalUnit?: string; performingLab: string }
export interface Trend { analyteKey: string; analyteName: string; series: { method: string | null; unit: string; unitFamily: string; points: TrendPoint[] }[]; separate: { recordId: string; at: string | null; originalValue: number | string; originalUnit?: string; method?: string; performingLab: string; reason: "METHOD_UNKNOWN" | "METHOD_DIFFERS" | "UNIT_UNKNOWN" | "UNIT_FAMILY_DIFFERS" | "NOT_NUMERIC" | "WITHDRAWN" }[] }
export interface Caregiver { id: string; caregiverSub: string; ownerSub: string; expiresAt: string; status: string }
export interface Share { id: string; label: string | null; recordCount: number; expiresAt: string; status: "ACTIVE" | "EXPIRED" | "REVOKED"; accessCount: number; lastAccessAt: string | null }
export type Accreditation = { status: "VERIFIED"; body: string; validUntil: string; scopeTests: string[] | null } | { status: "NOT_VERIFIED"; reason: string };
export interface CompareLab { labId: string; name: string; rank?: number; totalMinor?: number; testsMinor?: number; collectionFeeMinor?: number; turnaroundHours?: number | null; distanceKm?: number | null; reasons?: string[]; covers?: string[]; missing?: string[]; partnerId: string | null; accreditation: Accreditation; hours: { declared: unknown; openNow: boolean | null; verified: false }; homeCollection: boolean; rating: { status: "NOT_AVAILABLE"; average: null; count: 0 }; tests: { code: string; name: string; nameAr?: string; priceMinor: number }[] }
export interface Compare { testCodes: string[]; rankedByCommission: false; ranked: CompareLab[]; partial: CompareLab[]; split: { allowed: boolean; reason: string; plan?: { labId: string; testCodes: string[] }[] } }
export interface LabOrder { id: string; labOrderId: string; version: number; status: "ISSUED" | "CANCELLED" | "SUPERSEDED" | "FULFILLED" | "EXPIRED"; priority: string; tests: { code: string; nameEn: string; nameAr?: string; fasting?: boolean }[]; validUntil: string | null; issuedAt: string; digestSha256: string; prescriber: { name?: string; nameAr?: string; specialty?: string; licenceVerified: boolean }; bookingId: string | null; followUp: { providerId: string; path: string } | null }

async function call<T>(token: string | null, method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${window.location.origin}/api/v1${path}`, { method, headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw toApiError(r.status, json);
  return json as T;
}
const useTok = () => useAuth().user?.token ?? null;
const q = (o: Record<string, string | undefined>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v) p.set(k, v); const s = p.toString(); return s ? `?${s}` : ""; };

export type Profile = { dependantId?: string; ownerSub?: string };
export const useWalletReports = (p: Profile = {}) => { const t = useTok(); return useQuery({ queryKey: ["wallet", "reports", p], retry: 0, queryFn: () => call<{ access: string; items: WalletItem[] }>(t, "GET", `/me/wallet/reports${q(p)}`) }); };
export const useWalletReport = (id: string, p: Profile = {}) => { const t = useTok(); return useQuery({ queryKey: ["wallet", "report", id, p], enabled: !!id, retry: 0, queryFn: () => call<WalletReport>(t, "GET", `/me/wallet/reports/${encodeURIComponent(id)}${q(p)}`) }); };
export const useWalletTrends = (p: Profile = {}) => { const t = useTok(); return useQuery({ queryKey: ["wallet", "trends", p], retry: 0, queryFn: () => call<{ rule: string; items: Trend[] }>(t, "GET", `/me/wallet/trends${q(p)}`) }); };
export const useCaregivers = () => { const t = useTok(); return useQuery({ queryKey: ["wallet", "caregivers"], retry: 0, queryFn: () => call<Caregiver[]>(t, "GET", "/me/wallet/caregivers") }); };
export const useSharedWithMe = () => { const t = useTok(); return useQuery({ queryKey: ["wallet", "sharedWithMe"], retry: 0, queryFn: () => call<Caregiver[]>(t, "GET", "/me/wallet/shared-with-me") }); };
export const useShares = () => { const t = useTok(); return useQuery({ queryKey: ["wallet", "shares"], retry: 0, queryFn: () => call<Share[]>(t, "GET", "/me/wallet/shares") }); };
export const useLabOrders = () => { const t = useTok(); return useQuery({ queryKey: ["labOrders"], retry: 0, queryFn: () => call<LabOrder[]>(t, "GET", "/me/lab-orders") }); };
export const useLabCompare = (a: { tests: string[]; orderId?: string; home: boolean; enabled: boolean }) => {
  const t = useTok();
  return useQuery({ queryKey: ["labCompare", a.tests.join(","), a.orderId, a.home], enabled: a.enabled && (a.tests.length > 0 || !!a.orderId), retry: 0, queryFn: () => call<Compare>(t, "GET", `/lab/compare${q({ tests: a.tests.join(","), orderId: a.orderId, home: a.home ? "1" : undefined })}`) });
};
function useWalletMutation<V, R>(fn: (t: string | null, v: V) => Promise<R>) {
  const t = useTok(); const qc = useQueryClient();
  return useMutation({ mutationFn: (v: V) => fn(t, v), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["wallet"] }); } });
}
export const useCreateShare = () => useWalletMutation((t, v: { recordIds: string[]; hours: number; label?: string; dependantId?: string }) => call<Share & { url: string; token: string }>(t, "POST", "/me/wallet/shares", v));
export const useRevokeShare = () => useWalletMutation((t, id: string) => call<{ ok: true }>(t, "DELETE", `/me/wallet/shares/${encodeURIComponent(id)}`));
export const useGrantCaregiver = () => useWalletMutation((t, v: { caregiverSub: string; days: number }) => call<Caregiver>(t, "POST", "/me/wallet/caregivers", v));
export const useRevokeCaregiver = () => useWalletMutation((t, id: string) => call<{ ok: true }>(t, "DELETE", `/me/wallet/caregivers/${encodeURIComponent(id)}`));
export const useUploadExternal = () => useWalletMutation((t, v: { fileName: string; mimeType: string; contentBase64: string; title?: string }) => call<WalletItem>(t, "POST", "/me/wallet/external-reports", v));
export const useClaimCode = () => { const t = useTok(); return useMutation({ mutationFn: () => call<{ code: string; expiresInHours: number }>(t, "POST", "/me/lab-orders/claim-code") }); };

/** Public, no login: the share link a patient gave to a doctor. A uniform 404 means unknown, expired or revoked. */
export const useSharedView = (token: string) => useQuery({ queryKey: ["walletShared", token], retry: 0, queryFn: async () => { const r = await fetch(`${window.location.origin}/api/v1/wallet/shared/${encodeURIComponent(token)}`, { headers: { Accept: "application/json" } }); const j = await r.json().catch(() => null); if (!r.ok) throw toApiError(r.status, j); return j as { expiresAt: string; label: string | null; notice: string; items: (WalletItem & { results: WalletResult[] })[] }; } });

/** Authenticated PDF download (the API streams it; we save the blob). */
export async function downloadPdf(token: string | null, id: string, lang: string, p: Profile = {}) {
  const r = await fetch(`${window.location.origin}/api/v1/me/wallet/reports/${encodeURIComponent(id)}/pdf${q({ lang: lang.startsWith("ar") ? "ar" : "en", ...p })}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!r.ok) throw toApiError(r.status, await r.json().catch(() => null));
  const url = URL.createObjectURL(await r.blob()); const a = document.createElement("a"); a.href = url; a.download = `kiorex-lab-results-${id.slice(-8)}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5_000);
}
export const useToken = useTok;
