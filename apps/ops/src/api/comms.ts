import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

/** ADR-101 communications hub (ops). Ids, codes, states and attempt channels only: the API never returns contact points, variables or rendered text. */
export interface CommAttempt { channel: string; status: string; provider: string | null; failureCode: string | null; at: string }
export interface CommRow { id: string; product: string; orgId: string; purpose: string; templateKey: string; state: string; failureCode: string | null; dryRun: boolean; plannedChannels: string[]; attempts: CommAttempt[]; createdAt: string }
export interface CommTemplate { id: string; key: string; version: number; purposes: string[]; variables: Record<string, string>; required: string[]; textEn: string; textAr: string; subjectEn: string; subjectAr: string; status: string; createdBy: string; approvedBy: string | null; decisionNote: string | null; createdAt: string }
export interface CommSender { id: string; orgId: string; market: string; emailFromName: string | null; replyTo: string | null; smsSenderId: string | null; whatsappMode: string; status: string; createdBy: string; approvedBy: string | null; createdAt: string }

const KEY = ["comms"] as const;
export const useCommunications = (product: string, state: string) => useQuery({ queryKey: [...KEY, "list", product, state], refetchInterval: 15_000, queryFn: () => rawApi<CommRow[]>("GET", `/admin/comms/communications?${new URLSearchParams({ ...(product ? { product } : {}), ...(state ? { state } : {}) })}`) });
export const useCommTemplates = () => useQuery({ queryKey: [...KEY, "templates"], queryFn: () => rawApi<CommTemplate[]>("GET", "/admin/comms/templates") });
export const useCommSenders = () => useQuery({ queryKey: [...KEY, "senders"], queryFn: () => rawApi<CommSender[]>("GET", "/admin/comms/senders") });
const useInv = () => { const qc = useQueryClient(); return () => void qc.invalidateQueries({ queryKey: KEY }); };
export const useDecideTemplate = () => { const inv = useInv(); return useMutation({ mutationFn: (v: { id: string; decision: "APPROVE" | "REJECT"; note?: string }) => rawApi<CommTemplate>("POST", `/admin/comms/templates/${v.id}/decision`, { decision: v.decision, ...(v.note ? { note: v.note } : {}) }), onSuccess: inv }); };
export const useDecideSender = () => { const inv = useInv(); return useMutation({ mutationFn: (v: { id: string; decision: "APPROVE" | "REJECT"; note?: string }) => rawApi<CommSender>("POST", `/admin/comms/senders/${v.id}/decision`, { decision: v.decision, ...(v.note ? { note: v.note } : {}) }), onSuccess: inv }); };
