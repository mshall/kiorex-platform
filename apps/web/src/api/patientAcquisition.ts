import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D> };

export interface ActivationLandingView {
  status: "READY" | "EXPIRED" | "INVALID" | "FEATURE_DISABLED";
  providerDisplayName?: string;
  vertical?: string;
  marketCode?: string;
  branchLabel?: string | null;
  locale?: "ar" | "en" | null;
}

export const activationErrorKey = (code: string | undefined) =>
  code === "ACTIVATION_EXPIRED" || code === "GONE"
    ? "expired"
    : code === "FEATURE_DISABLED"
      ? "off"
      : code === "ACTIVATION_INVALID" || code === "NOT_FOUND"
        ? "invalid"
        : "generic";

export const useActivationLanding = (token: string) =>
  useQuery({
    queryKey: ["patient-acquisition-activate", token],
    enabled: Boolean(token),
    retry: 0,
    queryFn: () => unwrap(raw.GET<ActivationLandingView>(`/api/v1/patient-acquisition/activate/${encodeURIComponent(token)}`)),
  });
