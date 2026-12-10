import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./client";

type R<D> = Promise<{ data?: D; error?: unknown; response: Response }>;
const raw = api as unknown as { GET<D>(p: string): R<D>; POST<D>(p: string, o: { body: unknown }): R<D> };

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

export interface ActivationRedeemResult { next: string; clinicalAccessGranted: false }

const path = (token: string, step: "redeem-preview" | "redeem") => `/api/v1/patient-acquisition/activate/${encodeURIComponent(token)}/${step}`;
const body = (dependantId: string | null) => (dependantId ? { dependantId } : {});

export const previewActivation = (token: string, dependantId: string | null) =>
  unwrap(raw.POST<ActivationRedeemResult>(path(token, "redeem-preview"), { body: body(dependantId) }));
export const redeemActivation = (token: string, dependantId: string | null) =>
  unwrap(raw.POST<ActivationRedeemResult>(path(token, "redeem"), { body: body(dependantId) }));

const REDEEM_ERRORS: Record<string, string> = {
  RECIPIENT_MISMATCH: "mismatch",
  RECIPIENT_PHONE_REQUIRED: "phone",
  ACTIVATION_UNBOUND: "unbound",
  ALREADY_LINKED: "linked",
  ACTIVATION_REVOKED: "revoked",
  ACTIVATION_EXPIRED: "expired",
  DEPENDANT_NOT_ALLOWED: "dependant",
};
export const activationRedeemErrorKey = (code: string) => REDEEM_ERRORS[code] ?? "generic";
