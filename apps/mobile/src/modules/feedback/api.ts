// Patient feedback engine (contracts 1.64.0): the one review form (Kiorly bookings and orders, or a product's signed invitation) and the public ratings.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o?: { body?: unknown }): R<D> };
const enc = encodeURIComponent;

export type ProviderType = "CLINIC_DOCTOR" | "NURSE" | "PHYSIO" | "PHARMACY" | "LAB" | "RADIOLOGY" | "DENTAL";
export interface Label { key: string; en: string; ar: string }
export interface ReviewForm {
  providerType: ProviderType; providerName: { en: string | null; ar: string | null }; source: string; completed: boolean; editable: boolean; askRecommend: boolean;
  config: { dimensions: (Label & { required: boolean })[]; tags: (Label & { tone: "POSITIVE" | "NEGATIVE" })[]; maxComment: number; maxTags: number };
  review: { id: string; overall: number; dimensions: Record<string, number>; tags: string[]; comment: string | null; recommendNps: number | null; editableUntil: string } | null;
}
export interface ReviewInput { overall: number; dimensions?: Record<string, number>; tags?: string[]; comment?: string; recommendNps?: number; locale?: "ar" | "en" }
export interface SubmitResult { outcome: "PUBLISHED" | "PENDING_MODERATION" | "NO_COMMENT"; stripped: string[]; review: { editableUntil: string } }
export interface Summary { average: number; count: number; distribution: Record<string, number>; dimensions: (Label & { average: number })[]; isNew: boolean }
export interface PublicReview { id: string; overall: number; comment: string | null; author: string | null; reply: { text: string } | null; createdAt: string; tags: Label[] }

export type FormSource = { token: string } | { kind: "booking" | "pharmacy" | "lab" | "imaging"; id: string };
const path = (s: FormSource) => ("token" in s ? `/api/v1/feedback/invite/${enc(s.token)}` : `/api/v1/feedback/services/${s.kind}/${enc(s.id)}`);
export const labelOf = (l: { en: string; ar: string }, lang: string) => (lang.startsWith("ar") ? l.ar : l.en);
export const NEW_BELOW = 3;

export const useReviewForm = (s: FormSource) => useQuery({ queryKey: ["fb-form", path(s)], retry: 0, queryFn: () => send(raw.GET<ReviewForm>(path(s))) });
export const useSubmitReview = (s: FormSource) => { const qc = useQueryClient(); return useMutation({ mutationFn: (b: ReviewInput) => send(raw.POST<SubmitResult>(path(s), { body: b })), onSuccess: () => void qc.invalidateQueries({ queryKey: ["fb"] }) }); };
export const useProviderSummary = (type: ProviderType, ref: string) => useQuery({ queryKey: ["fb", "sum", type, ref], enabled: !!ref, queryFn: () => send(raw.GET<Summary>(`/api/v1/feedback/providers/${type}/${enc(ref)}/summary`)) });
export const useProviderReviews = (type: ProviderType, ref: string) => useQuery({ queryKey: ["fb", "list", type, ref], enabled: !!ref, queryFn: () => send(raw.GET<{ items: PublicReview[]; total: number }>(`/api/v1/feedback/providers/${type}/${enc(ref)}/reviews?sort=recent`)) });
