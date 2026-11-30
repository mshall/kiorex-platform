// CHANNEL-CFG: typed hooks over /api/v1/admin/channels/*. Nothing here sends or receives a secret value: secrets appear as SET / MISSING only.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

const B = "/admin/channels";
export type CfgChannel = "payments" | "whatsapp_messages" | "whatsapp_bot" | "email" | "sms";
export interface CheckRow { id: string; phase: string; title: string; owner: string; evidence: string; state: "PASS" | "FAIL" | "PENDING" | "NA"; auto?: string }
export interface ChannelCfgRow {
  channel: CfgChannel; configured: boolean; mode: "simulated" | "sandbox" | "live"; configuredProvider: string | null; providers: string[]; runtimeMode: "mock" | "real" | null; runtimeProblems: string[];
  testMode: { on: boolean; allowlistSize: number }; secrets: Record<string, string>; configProblems: string[]; deadLetter: Record<string, number>; checklist: CheckRow[];
}
export interface ChannelsOverview { environment: string; documentLoaded: boolean; problems: string[]; warnings: string[]; channels: ChannelCfgRow[] }
export interface FounderValue { key: string; kind: "secret-reference" | "setting"; required: string; needed: string; secretPurpose?: string }
export interface CatalogueChannel { channel: CfgChannel; providers: Array<{ id: string; label: string; modes: string[]; needsHuman: string[]; note: string | null; founderValues: FounderValue[] }> }
export interface DeadLetterRow { id: string; messageId: string; channel: string; status: string; attempts: number; lastError: string; nextAttemptAt: string | null; deadReason: string | null }
export interface TestResult { channel: string; ok?: boolean; kind?: string; status?: string; mode?: string; error?: string | null; hint?: string; vendorCalled?: boolean; note?: string }

export const useChannelsOverview = () => useQuery({ queryKey: ["chan", "overview"], queryFn: () => rawApi<ChannelsOverview>("GET", B) });
export const useChannelsCatalogue = () => useQuery({ queryKey: ["chan", "catalogue"], queryFn: () => rawApi<CatalogueChannel[]>("GET", `${B}/catalogue`) });
export const useDeadLetters = () => useQuery({ queryKey: ["chan", "dead"], queryFn: () => rawApi<DeadLetterRow[]>("GET", `${B}/dead-letters/list`) });
export function useChannelCfgActions() {
  const qc = useQueryClient(); const done = () => void qc.invalidateQueries({ queryKey: ["chan"] });
  return {
    test: useMutation({ mutationFn: (v: { channel: CfgChannel; to?: string }) => rawApi<TestResult>("POST", `${B}/${v.channel}/test`, v.to ? { to: v.to } : {}), onSuccess: done }),
    decide: useMutation({ mutationFn: (v: { id: string; action: "requeue" | "discard" }) => rawApi<DeadLetterRow>("POST", `${B}/dead-letters/${v.id}`, { action: v.action }), onSuccess: done }),
    validate: useMutation({ mutationFn: (document: unknown) => rawApi<{ problems: string[]; warnings: string[] }>("POST", `${B}/validate`, { document }) }),
  };
}
