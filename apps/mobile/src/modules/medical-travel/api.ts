// The traveller's own medical trips (GET /api/v1/medical-travel/trips). Read only: arranging and changing is done by the licensed company.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "@/api/client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D> };

export interface TravelTrip {
  id: string; reference: string; status: string;
  responsibleAgency: { nameEn: string; nameAr: string; supportContact: string | null };
  itinerary: Array<{ id: string; title: string; status: string; startsAt: string; location: string | null; atRisk: boolean }>;
}
export const useMyTrips = () => useQuery({ queryKey: ["medical-travel", "trips"], retry: 0, queryFn: () => send(raw.GET<TravelTrip[]>("/api/v1/medical-travel/trips")) });

/** Driver view: only my own transfers, in the companies where I am a driver. */
const post = api as unknown as { POST<D>(p: string, o: { body: unknown }): R<D> };
export interface DriverTask { id: string; agencyId: string; pickup: string; dropoff: string; startsAt: string; status: string; traveller: string; flightRef: string | null; passengers: number }
export const useDriverAgencies = (enabled: boolean) => useQuery({ queryKey: ["medical-travel", "agencies"], retry: 0, enabled, queryFn: () => send(raw.GET<Array<{ id: string; myRole: string }>>("/api/v1/medical-travel/agencies")).then((a) => a.filter((x) => x.myRole === "DRIVER").map((x) => x.id)) });
export const useDriverTasks = (agencyIds: string[]) => useQuery({
  queryKey: ["medical-travel", "driver-tasks", agencyIds], retry: 0, enabled: agencyIds.length > 0,
  queryFn: async () => (await Promise.all(agencyIds.map((agencyId) => send(raw.GET<Omit<DriverTask, "agencyId">[]>(`/api/v1/medical-travel/agencies/${encodeURIComponent(agencyId)}/my-tasks`)).then((rows) => rows.map((r) => ({ ...r, agencyId })))))).flat(),
});
export function useDriverUpdate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (x: { agencyId: string; id: string; status: "EN_ROUTE" | "ON_BOARD" | "COMPLETED" }) => send(post.POST<{ id: string }>(`/api/v1/medical-travel/agencies/${encodeURIComponent(x.agencyId)}/my-tasks/${encodeURIComponent(x.id)}`, { body: { status: x.status } })),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["medical-travel", "driver-tasks"] }),
  });
}
