// Kiorex Digital Health Passport on the app: the SAME server APIs as the web (/api/v1/me/passport/*). The QR holds only a short-lived signed token (no personal details); history rows are ids and codes.
// These routes are not in the generated client yet, so they go through the same typed client with a path cast.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "./client";

export type PassportPurpose = "IDENTITY_SHARE" | "CHECK_IN";
export type PassportField = "name" | "dob" | "sex" | "phone" | "nationalIdLast4" | "nationalIdFull";
export interface PassportToken { token: string; jti: string; purpose: PassportPurpose; dependantId: string | null; issuedAt: string; expiresAt: string; ttlSeconds: number }
export interface PassportGrant { id: string; dependantId: string | null; providerOrgId: string; providerProduct: string; providerName: string | null; fields: PassportField[]; purpose: string; grantedAt: string; expiresAt: string | null; revokedAt: string | null; active: boolean }
export interface PassportEvent { id: string; kind: string; jti: string | null; dependantId: string | null; providerOrgId: string | null; providerProduct: string | null; providerName: string | null; purpose: string | null; fields: string[]; reasonCode: string | null; createdAt: string }
export interface PassportShares { grants: PassportGrant[]; events: PassportEvent[] }
export interface PassportApproval { id: string; dependantId: string | null; providerOrgId: string; providerProduct: string; providerName: string | null; purpose: string; requestedFields: PassportField[]; createdAt: string; expiresAt: string }

type Loose = { GET(p: string, o?: unknown): Promise<never>; POST(p: string, o?: unknown): Promise<never> };
const raw = api as unknown as Loose;
const B = "/api/v1/me/passport";
const get = <T,>(p: string) => send(raw.GET(`${B}${p}`) as never) as Promise<T>;
const post = <T,>(p: string, body?: unknown) => send(raw.POST(`${B}${p}`, body === undefined ? undefined : { body }) as never) as Promise<T>;

export const passportKeys = { shares: ["passport", "shares"] as const, pending: ["passport", "pending"] as const };
export const usePassportShares = () => useQuery({ queryKey: passportKeys.shares, retry: 0, refetchInterval: 6000, queryFn: () => get<PassportShares>("/shares") });
export const usePassportPending = () => useQuery({ queryKey: passportKeys.pending, retry: 0, refetchInterval: 4000, queryFn: () => get<PassportApproval[]>("/pending-approvals") });
export const useIssuePassport = () => { const qc = useQueryClient(); return useMutation({ mutationFn: (v: { purpose: PassportPurpose; dependantId?: string }) => post<PassportToken>("/tokens", v), onSuccess: () => void qc.invalidateQueries({ queryKey: passportKeys.shares }) }); };
export const useRevokePassportShare = () => { const qc = useQueryClient(); return useMutation({ mutationFn: (id: string) => post<{ ok: boolean }>(`/shares/${encodeURIComponent(id)}/revoke`), onSuccess: () => void qc.invalidateQueries({ queryKey: passportKeys.shares }) }); };
export const useRevokeAllPassport = () => { const qc = useQueryClient(); return useMutation({ mutationFn: () => post<{ ok: boolean; revokedTokens: number }>("/tokens/revoke-all"), onSuccess: () => { void qc.invalidateQueries({ queryKey: passportKeys.shares }); void qc.invalidateQueries({ queryKey: passportKeys.pending }); } }); };
export const useDecidePassport = () => { const qc = useQueryClient(); return useMutation({ mutationFn: (v: { id: string; decision: "approve" | "deny"; fields?: PassportField[] }) => post<{ ok: boolean; status: string }>(`/approvals/${encodeURIComponent(v.id)}`, { decision: v.decision, ...(v.fields ? { fields: v.fields } : {}) }), onSuccess: () => { void qc.invalidateQueries({ queryKey: passportKeys.shares }); void qc.invalidateQueries({ queryKey: passportKeys.pending }); } }); };
