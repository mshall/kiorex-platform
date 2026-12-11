// The traveller's own medical trips (GET /api/v1/medical-travel/trips). Read only: arranging and changing is done by the licensed company.
import { useQuery } from "@tanstack/react-query";
import { api, send } from "@/api/client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D> };

export interface TravelTrip {
  id: string; reference: string; status: string;
  responsibleAgency: { nameEn: string; nameAr: string; supportContact: string | null };
  itinerary: Array<{ id: string; title: string; status: string; startsAt: string; location: string | null; atRisk: boolean }>;
}
export const useMyTrips = () => useQuery({ queryKey: ["medical-travel", "trips"], retry: 0, queryFn: () => send(raw.GET<TravelTrip[]>("/api/v1/medical-travel/trips")) });
