import { useQuery } from "@tanstack/react-query";
import { rawApi } from "@/api/client";

export const useInsurancePartners = () =>
  useQuery({
    queryKey: ["ops", "insurance", "partners"],
    queryFn: () => rawApi("GET", "/admin/insurance-control/partners"),
  });

export const useInsuranceAdapters = () =>
  useQuery({
    queryKey: ["ops", "insurance", "adapters"],
    queryFn: () => rawApi("GET", "/admin/insurance-control/adapters"),
  });

export const useInsuranceHealth = () =>
  useQuery({
    queryKey: ["ops", "insurance", "health"],
    queryFn: () => rawApi("GET", "/admin/insurance-control/health"),
  });
