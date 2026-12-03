import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rawApi } from "./client";

/** G-P1-07: lab results held because they named an account other than the one that placed the order. Super admin only; opaque ids only. */
export type HoldStatus = "HELD" | "DELIVERED" | "REJECTED";
export interface LabHold { id: string; registrationId: string | null; labId: string; orderId: string; reportId: string; reportVersion: number; mergeId: string | null; reasonCode: string; status: HoldStatus; labNotice: "PENDING" | "SENT" | "FAILED"; labNoticeError: string | null; decidedBy: string | null; decidedAt: string | null; note: string | null; heldAt: string }

const KEY = ["lab-result-holds"] as const;
export const useLabHolds = (status: string) => useQuery({ queryKey: [...KEY, status], queryFn: () => rawApi<LabHold[]>("GET", `/admin/lab/result-holds${status ? `?status=${encodeURIComponent(status)}` : ""}`) });
export const useLabHoldCount = (enabled: boolean) => useQuery({ queryKey: [...KEY, "count"], enabled, refetchInterval: 60_000, queryFn: () => rawApi<{ held: number }>("GET", "/admin/lab/result-holds/count") });
const useInv = () => { const qc = useQueryClient(); return () => void qc.invalidateQueries({ queryKey: KEY }); };
export const useDecideHold = () => { const inv = useInv(); return useMutation({ mutationFn: (v: { id: string; decision: "DELIVER" | "REJECT"; note: string }) => rawApi<LabHold & { placed: string | null }>("POST", `/admin/lab/result-holds/${encodeURIComponent(v.id)}/decision`, { decision: v.decision, note: v.note }), onSuccess: inv }); };
export const useResendHoldNotice = () => { const inv = useInv(); return useMutation({ mutationFn: (id: string) => rawApi<{ labNotice: string }>("POST", `/admin/lab/result-holds/${encodeURIComponent(id)}/notify-lab`, {}), onSuccess: inv }); };
