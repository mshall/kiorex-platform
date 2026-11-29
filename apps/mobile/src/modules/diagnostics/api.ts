// Diagnostics programme (ADR-100..104) patient hooks: lab comparison, Diagnostic Wallet, lab orders. Same routes as the web app; every one is behind a default-OFF flag (403 FEATURE_DISABLED renders "unavailable").
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o: { body?: unknown }): R<D>; DELETE<D>(p: string): R<D> };

export type VerifyStatus = "VERIFIED" | "UNVERIFIED" | "WITHDRAWN" | null;
export interface WalletItem { id: string; kind: string; title: string | null; source: "LAB" | "PATIENT"; verifyStatus: VerifyStatus; withdrawn: boolean; withdrawnReason: string | null; reportVersion: number | null; performingLab: { name: string; branch?: string } | null; collectedAt: string | null; signedAt: string | null; itemCount: number | null }
export interface WalletResult { analyteName: string; value: number | string; unit?: string; refLow?: number | null; refHigh?: number | null; refText?: string; flag?: string; method?: string }
export interface WalletReport extends WalletItem { results: WalletResult[]; verification: { status: VerifyStatus; verifyRef: string | null } }
export interface Trend { analyteKey: string; analyteName: string; series: { method: string | null; unit: string; points: { recordId: string; at: string | null; value: number; unit: string; originalValue: number; originalUnit?: string; performingLab: string }[] }[]; separate: { recordId: string; originalValue: number | string; originalUnit?: string; method?: string; performingLab: string; reason: string }[] }
export interface Share { id: string; label: string | null; recordCount: number; expiresAt: string; status: "ACTIVE" | "EXPIRED" | "REVOKED"; accessCount: number }
export type Accreditation = { status: "VERIFIED"; body: string; validUntil: string } | { status: "NOT_VERIFIED"; reason: string };
export interface CompareLab { labId: string; name: string; rank?: number; totalMinor?: number; testsMinor?: number; collectionFeeMinor?: number; turnaroundHours?: number | null; distanceKm?: number | null; reasons?: string[]; missing?: string[]; accreditation: Accreditation; hours: { openNow: boolean | null }; homeCollection: boolean }
export interface Compare { ranked: CompareLab[]; partial: CompareLab[]; split: { allowed: boolean; reason: string } }
export interface LabOrder { id: string; labOrderId: string; status: "ISSUED" | "CANCELLED" | "SUPERSEDED" | "FULFILLED" | "EXPIRED"; tests: { code: string; nameEn: string; nameAr?: string }[]; validUntil: string | null; prescriber: { name?: string; nameAr?: string; licenceVerified: boolean }; bookingId: string | null; followUp: { providerId: string; path: string } | null }

export const useWalletReports = () => useQuery({ queryKey: ["wallet", "reports"], retry: 0, queryFn: () => send(raw.GET<{ items: WalletItem[] }>("/api/v1/me/wallet/reports")) });
export const useWalletReport = (id: string) => useQuery({ queryKey: ["wallet", "report", id], enabled: !!id, retry: 0, queryFn: () => send(raw.GET<WalletReport>(`/api/v1/me/wallet/reports/${encodeURIComponent(id)}`)) });
export const useWalletTrends = () => useQuery({ queryKey: ["wallet", "trends"], retry: 0, queryFn: () => send(raw.GET<{ items: Trend[] }>("/api/v1/me/wallet/trends")) });
export const useShares = () => useQuery({ queryKey: ["wallet", "shares"], retry: 0, queryFn: () => send(raw.GET<Share[]>("/api/v1/me/wallet/shares")) });
export function useCreateShare() { const qc = useQueryClient(); return useMutation({ mutationFn: (b: { recordIds: string[]; hours: number }) => send(raw.POST<Share & { url: string }>("/api/v1/me/wallet/shares", { body: b })), onSuccess: () => void qc.invalidateQueries({ queryKey: ["wallet", "shares"] }) }); }
export function useRevokeShare() { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => send(raw.DELETE<{ ok: true }>(`/api/v1/me/wallet/shares/${encodeURIComponent(id)}`)), onSuccess: () => void qc.invalidateQueries({ queryKey: ["wallet", "shares"] }) }); }
export const useLabOrders = () => useQuery({ queryKey: ["labOrders"], retry: 0, queryFn: () => send(raw.GET<LabOrder[]>("/api/v1/me/lab-orders")) });
export const useLabCompare = (a: { tests: string[]; orderId?: string; home: boolean }) => useQuery({ queryKey: ["labCompare", a.tests.join(","), a.orderId, a.home], enabled: a.tests.length > 0 || !!a.orderId, retry: 0, queryFn: () => send(raw.GET<Compare>(`/api/v1/lab/compare?${new URLSearchParams({ ...(a.tests.length ? { tests: a.tests.join(",") } : {}), ...(a.orderId ? { orderId: a.orderId } : {}), ...(a.home ? { home: "1" } : {}) })}`)) });
