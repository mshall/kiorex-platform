import { useEffect, useRef } from "react";
import { enterLangApp } from "@/i18n/LangRouter";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/auth/AuthProvider";
import { getManager } from "@/auth/oidc";
import { LoadingState } from "@/components/states";
import { safeNext } from "@/lib/onboarding";

const CANCELLED = new Set(["access_denied", "login_required", "interaction_required", "consent_required"]);

/** Back from Passport. A cancelled or refused sign-in goes to the entry page with a calm message; success goes through /welcome, which sends existing members straight on and new members into first-run onboarding. */
export default function AuthCallbackPage() {
  const { completeLogin } = useAuth();
  const { t } = useTranslation();
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; // StrictMode double-invoke: the code can only be exchanged once
    ran.current = true;
    const err = new URLSearchParams(window.location.search).get("error");
    if (err) {
      void getManager().clearStaleState().catch(() => undefined);
      enterLangApp(`/signin?reason=${CANCELLED.has(err) ? "cancelled" : "error"}`);
      return;
    }
    completeLogin()
      .then((to) => { const next = safeNext(to); enterLangApp(`/welcome?next=${encodeURIComponent(next)}`); })
      .catch(() => enterLangApp("/signin?reason=error"));
  }, [completeLogin]);
  return <LoadingState label={t("auth.signingIn")} />;
}
