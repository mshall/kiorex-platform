import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { configureApi } from "@/api/client";
import { getManager, toAuthUser, type AuthUser } from "./oidc";

type Status = "loading" | "signedOut" | "signedIn";
export interface AuthCtx {
  status: Status;
  user: AuthUser | null;
  login: (returnTo?: string) => Promise<void>;
  logout: () => Promise<void>;
  /** KA-10: sign in again at Passport (TOTP) so the token carries a fresh acr=mfa / auth_time, then come back here. */
  stepUp?: (returnTo?: string) => Promise<void>;
  completeLogin: () => Promise<string>;
}
export const AuthContext = createContext<AuthCtx | null>(null);
const RETURN_KEY = "kx-return-to";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const userRef = useRef<AuthUser | null>(null);
  // true while the RP-initiated logout navigation to Passport /session/end is in flight (see logout())
  const signingOut = useRef(false);
  // layout effect: runs before any child's passive effect, so a request fired right after sign-in sees the new token
  useLayoutEffect(() => { userRef.current = user; }, [user]);

  useEffect(() => {
    configureApi({
      getToken: async () => userRef.current?.token ?? null,
      onUnauthorized: () => { void getManager().removeUser().then(() => { setUser(null); setStatus("signedOut"); }); },
    });
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const m = getManager();
      const u = await m.getUser();
      if (!alive) return;
      if (u && !u.expired) { setUser(toAuthUser(u)); setStatus("signedIn"); } else { setStatus("signedOut"); }
      m.events.addUserLoaded((nu) => { setUser(toAuthUser(nu)); setStatus("signedIn"); });
      m.events.addUserUnloaded(() => { setUser(null); if (!signingOut.current) setStatus("signedOut"); });
    })().catch(() => alive && setStatus("signedOut"));
    return () => { alive = false; };
  }, []);

  const login = useCallback(async (returnTo?: string) => {
    sessionStorage.setItem(RETURN_KEY, returnTo ?? window.location.pathname + window.location.search);
    await getManager().signinRedirect();
  }, []);

  const stepUp = useCallback(async (returnTo?: string) => {
    sessionStorage.setItem(RETURN_KEY, returnTo ?? window.location.pathname + window.location.search);
    await getManager().signinRedirect({ prompt: "login", acr_values: "urn:kiorex:acr:mfa" });
  }, []);

  const logout = useCallback(async () => {
    // signoutRedirect() drops the local user first. If that flipped status to "signedOut", RequireOps would immediately
    // start a new sign-in redirect, cancelling the /session/end navigation: the Passport session would survive and the
    // user would be signed straight back in. Stay in "loading" until the browser leaves for Passport.
    signingOut.current = true;
    setStatus("loading");
    try {
      await getManager().signoutRedirect();
    } catch (e) {
      signingOut.current = false;
      setUser(null);
      setStatus("signedOut");
      throw e;
    }
  }, []);

  const completeLogin = useCallback(async () => {
    const u = await getManager().signinRedirectCallback();
    setUser(toAuthUser(u)); setStatus("signedIn");
    const back = sessionStorage.getItem(RETURN_KEY) ?? "/";
    sessionStorage.removeItem(RETURN_KEY);
    return back;
  }, []);

  const value = useMemo(() => ({ status, user, login, logout, stepUp, completeLogin }), [status, user, login, logout, stepUp, completeLogin]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
