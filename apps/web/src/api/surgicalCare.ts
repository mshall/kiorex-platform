import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
type Opts = { body?: unknown };
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o?: Opts): R<D> };

const BASE = "/api/v1/surgical-care";

export interface SurgicalProcedure {
  id: string;
  procedureId: string;
  specialty: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  complexity: string;
  publicationStatus: string;
}

export interface SurgicalCase {
  id: string;
  market: string;
  procedureId?: string | null;
  operatingModel: string;
  journeyStatus: string;
  medicalReadiness: string;
  clinicalConsentRecorded: boolean;
  coordinatorRef?: string | null;
  preferredLanguage: string;
}

export function useSurgicalProcedures(market = "EG") {
  return useQuery({
    queryKey: ["surgical-procedures", market],
    queryFn: () => unwrap(raw.GET<SurgicalProcedure[]>(`${BASE}/procedures?market=${encodeURIComponent(market)}`)),
  });
}

export function useSurgicalCaseWorkspace(caseId: string | undefined) {
  return useQuery({
    queryKey: ["surgical-case-workspace", caseId],
    enabled: !!caseId,
    queryFn: () => unwrap(raw.GET<Record<string, unknown>>(`${BASE}/cases/${encodeURIComponent(caseId!)}/workspace`)),
  });
}

export function useCreateSurgicalInquiry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      market?: string;
      procedureId?: string;
      operatingModel?: string;
      preferredLanguage?: string;
      intakeJson?: Record<string, unknown>;
    }) => unwrap(raw.POST<SurgicalCase>(`${BASE}/cases`, { body })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["surgical-cases"] }),
  });
}

/** The server returns only the cases the signed-in person takes part in. */
export function useSurgicalCases() {
  return useQuery({ queryKey: ["surgical-cases"], queryFn: () => unwrap(raw.GET<SurgicalCase[]>(`${BASE}/cases`)) });
}

export function useSurgicalPatientActions(caseId: string | undefined) {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: ["surgical-case-workspace", caseId] });
  return {
    accept: useMutation({ mutationFn: (quotationId: string) => unwrap(raw.POST(`${BASE}/quotations/${encodeURIComponent(quotationId)}/accept`, { body: {} })), onSettled: refresh }),
    decline: useMutation({ mutationFn: (quotationId: string) => unwrap(raw.POST(`${BASE}/quotations/${encodeURIComponent(quotationId)}/decline`, { body: {} })), onSettled: refresh }),
    complication: useMutation({ mutationFn: () => unwrap(raw.POST(`${BASE}/cases/${encodeURIComponent(caseId!)}/complication`, { body: {} })), onSuccess: refresh }),
  };
}

export function useSurgicalOpsCenter(market?: string) {
  const q = market ? `?market=${encodeURIComponent(market)}` : "";
  return useQuery({
    queryKey: ["surgical-ops", market ?? "ALL"],
    queryFn: () => unwrap(raw.GET<Record<string, unknown>>(`${BASE}/ops/control-center${q}`)),
  });
}

export function useHospitalPartnerCases(facilityRef: string) {
  return useQuery({
    queryKey: ["surgical-hospital-portal", facilityRef],
    enabled: !!facilityRef,
    queryFn: () =>
      unwrap(
        raw.GET<Record<string, unknown>>(
          `${BASE}/partners/hospital/${encodeURIComponent(facilityRef)}/cases`,
        ),
      ),
  });
}

export function useTravelPartnerReservations(partnerId: string) {
  return useQuery({
    queryKey: ["surgical-travel-portal", partnerId],
    enabled: !!partnerId,
    queryFn: () =>
      unwrap(
        raw.GET<Record<string, unknown>>(
          `${BASE}/travel/partners/${encodeURIComponent(partnerId)}/reservations`,
        ),
      ),
  });
}
