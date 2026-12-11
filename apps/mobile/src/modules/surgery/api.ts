// Domestic surgery and medical travel, patient side. Same routes as the web (apps/web/src/api/{medicalTravel,surgicalCare}.ts); all sit behind launch-locked flags,
// so a disabled flag comes back as FEATURE_DISABLED and the screens say so. Prices are indicative until a quotation; paying is never medical readiness.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o: { body: unknown }): R<D>; DELETE<D>(p: string): R<D> };

export const SC = "/api/v1/surgical-care";
export const MT = "/api/v1/medical-travel";

export interface Named { id: string; nameEn: string; nameAr: string }
export interface Procedure { procedureId: string; nameEn: string; nameAr: string }
export interface Combination { practitioner: Named; facility: Named; indicativePrice: { currency: string; fromMinor: number | null; toMinor: number | null } | null }
export interface SurgeryRequest { id: string; caseId: string; status: string; practitioner: Named | null; facility: Named | null }
export interface CaseWorkspace {
  viewerRole?: string; emergencyNote?: string;
  case: { id: string; journeyStatus: string; medicalReadiness: string; clinicalConsentRecorded: boolean; procedureId?: string | null };
  quotations?: { quotationId: string; status: string; patientPayableMinor: number; currency: string }[];
  travel?: { id: string; kind: string; status: string }[];
  states?: Record<"ar" | "en", Record<string, string>>;
}
export interface Package {
  id: string; procedureId: string; titleEn: string; titleAr: string; currency: string; totalMinor: number; priceValidTo: string; cancellationTerms: string; refundTerms: string;
  agency: Named & { languages: string[] }; options: { practitioner: Named; facility: Named }[]; included: string[]; excluded: string[];
}
export interface Inquiry { id: string; status: string; agency: Named; procedureId: string; quotations: { id: string; status: string; totalMinor: number; currency: string; validUntil: string; cancellationTerms: string; refundTerms?: string }[] }
export interface Coordination { id: string; product: string; service: string; status: string; agency: Named | null }
export interface DocumentShare { id: string; recordId: string; title: string; revokedAt: string | null; expiresAt: string }

export const useGet = <D,>(path: string | null) => useQuery({ queryKey: ["surgery", path], enabled: !!path, retry: 0, queryFn: () => send(raw.GET<D>(path!)) });

/** One mutation for every action on these screens; every list refreshes afterwards because one action changes several of them. Money-bearing actions are never retried. */
export const useAct = () => {
  const qc = useQueryClient();
  return useMutation({
    retry: 0,
    mutationFn: (v: { path: string; body?: unknown; method?: "POST" | "DELETE" }) => send(v.method === "DELETE" ? raw.DELETE<unknown>(v.path) : raw.POST<unknown>(v.path, { body: v.body ?? {} })),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["surgery"] }),
  });
};

export const money = (minor: number | null | undefined, currency: string, lang: string) =>
  minor == null ? "—" : new Intl.NumberFormat(lang.startsWith("ar") ? "ar-EG-u-nu-latn" : "en-GB", { style: "currency", currency }).format(minor / 100);
export const named = (x: { nameEn?: string; nameAr?: string } | null | undefined, lang: string) => (lang.startsWith("ar") ? x?.nameAr : x?.nameEn) ?? "";
