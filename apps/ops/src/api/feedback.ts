// Patient feedback engine (contracts 1.64.0): moderation queue, questions per provider type, lexicon and settings.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o?: { body?: unknown }): R<D>; PUT<D>(p: string, o?: { body?: unknown }): R<D> };
export const PROVIDER_TYPES = ["CLINIC_DOCTOR", "NURSE", "PHYSIO", "PHARMACY", "LAB", "RADIOLOGY", "DENTAL"] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];
export interface Dim { key: string; en: string; ar: string; active: boolean; order: number }
export interface Tag { key: string; en: string; ar: string; tone: "POSITIVE" | "NEGATIVE"; active: boolean }
export interface TypeConfig { providerType: ProviderType; version: number; dimensions: Dim[]; tags: Tag[] }
export interface Case {
  id: string; kind: "FILTER" | "REPORT" | "AI" | "EDIT" | string; reason: string; matches: { categories?: string[]; stripped?: string[]; reasons?: string[] } | null; status: string; resolution: string | null; note: string | null; createdAt: string;
  review: { id: string; providerType: ProviderType; providerRef: string; overall: number; tags: string[]; comment: string | null; commentState: string; status: string; reportCount: number; createdAt: string } | null;
}
export interface Lexicon { builtIn: { term: string; lang: string; category: string; active: boolean }[]; custom: { id: string; term: string; lang: string; category: string; active: boolean; createdAt: string }[]; categories: string[] }
export type Settings = Record<string, number | boolean>;

const K = ["ops", "feedback"];
export const useReviewQueue = (status: "OPEN" | "RESOLVED") => useQuery({ queryKey: [...K, "queue", status], queryFn: () => unwrap(raw.GET<Case[]>(`/api/v1/admin/feedback/moderation?status=${status}`)) });
export const useDecide = () => { const qc = useQueryClient(); return useMutation({ mutationFn: (b: { id: string; action: "APPROVE" | "HIDE" | "MASK"; reason: string; maskedText?: string }) => unwrap(raw.POST(`/api/v1/admin/feedback/moderation/${b.id}/decide`, { body: { action: b.action, reason: b.reason, ...(b.maskedText ? { maskedText: b.maskedText } : {}) } })), onSuccess: () => qc.invalidateQueries({ queryKey: K }) }); };
export const useTypeConfig = (t: ProviderType) => useQuery({ queryKey: [...K, "config", t], queryFn: () => unwrap(raw.GET<TypeConfig>(`/api/v1/admin/feedback/config/${t}`)) });
export const useSaveConfig = () => { const qc = useQueryClient(); return useMutation({ mutationFn: (c: { type: ProviderType; dimensions: Dim[]; tags: Tag[] }) => unwrap(raw.PUT<TypeConfig>(`/api/v1/admin/feedback/config/${c.type}`, { body: { dimensions: c.dimensions, tags: c.tags } })), onSuccess: () => qc.invalidateQueries({ queryKey: [...K, "config"] }) }); };
export const useLexicon = () => useQuery({ queryKey: [...K, "lexicon"], queryFn: () => unwrap(raw.GET<Lexicon>("/api/v1/admin/feedback/lexicon")) });
export const useSetTerm = () => { const qc = useQueryClient(); return useMutation({ mutationFn: (b: { term: string; lang: string; category: string; active: boolean }) => unwrap(raw.POST("/api/v1/admin/feedback/lexicon", { body: b })), onSuccess: () => qc.invalidateQueries({ queryKey: [...K, "lexicon"] }) }); };
export const useFeedbackSettings = () => useQuery({ queryKey: [...K, "settings"], queryFn: () => unwrap(raw.GET<Settings>("/api/v1/admin/feedback/settings")) });
export const useSaveSettings = () => { const qc = useQueryClient(); return useMutation({ mutationFn: (b: Settings) => unwrap(raw.PUT<Settings>("/api/v1/admin/feedback/settings", { body: b })), onSuccess: () => qc.invalidateQueries({ queryKey: [...K, "settings"] }) }); };
