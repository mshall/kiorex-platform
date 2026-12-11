import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./client";

/** Surgical discovery and medical travel calls. These routes are behind OFF flags, so they are called by path like the rest of surgical care. */
type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
type Verb = "POST" | "PUT" | "PATCH" | "DELETE";
const raw = api as unknown as Record<"GET" | Verb, <D>(p: string, o?: { body?: unknown }) => R<D>>;

export const MT = "/api/v1/medical-travel";
export const SC = "/api/v1/surgical-care/discovery";

export function useGet<D>(path: string | null) {
  return useQuery({ queryKey: ["mt", path], enabled: !!path, retry: false, queryFn: () => unwrap(raw.GET<D>(path!)) });
}

export function useSend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, body, method = "POST" }: { path: string; body?: unknown; method?: Verb }) => unwrap(raw[method]<Record<string, unknown>>(path, { body: body ?? {} })),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["mt"] }),
  });
}

export interface Named { id: string; nameEn: string; nameAr: string }
export interface Combination { practitioner: Named; facility: Named; indicativePrice: { currency: string; fromMinor: number | null; toMinor: number | null } | null }
export interface Procedure { procedureId: string; nameEn: string; nameAr: string }
