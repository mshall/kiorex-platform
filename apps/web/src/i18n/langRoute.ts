/**
 * Language in the URL (founder requirement, 29 Nov 2026). Every SPA route lives under /ar/... or /en/...; the language is the first path segment.
 * This file is pure (no React, no router, no DOM at import) so the redirect rules are unit tested in isolation.
 *
 * Rules:
 *  - an explicit /ar or /en prefix always wins and updates the stored choice;
 *  - with no prefix: the stored choice (localStorage `kx-lang`, mirrored in a cookie) wins, else Arabic. Accept-Language is NOT consulted;
 *  - /auth/callback is registered as the OIDC redirect URI in Passport and is never prefixed (the language is kept in storage instead);
 *  - redirects replace the history entry, so Back never loops.
 */
export const LANGS = ["ar", "en"] as const;
export type RouteLang = (typeof LANGS)[number];
export const DEFAULT_LANG: RouteLang = "ar";
export const LANG_STORAGE_KEY = "kx-lang";
export const LANG_COOKIE = "kx-lang";

export const isRouteLang = (v: unknown): v is RouteLang => v === "ar" || v === "en";
/** "ar-EG" -> "ar", anything else -> "en". */
export const toRouteLang = (v: string | null | undefined): RouteLang => (v && v.toLowerCase().startsWith("ar") ? "ar" : "en");

export interface Loc { pathname: string; search?: string; hash?: string }

/** `/ar/doctors/1` -> { lang: "ar", rest: "/doctors/1" }; `/ar` -> rest "/"; `/doctors/1` -> lang null. Case-insensitive prefix (`/AR/x` is treated as `/ar/x`). */
export function splitLangPath(pathname: string): { lang: RouteLang | null; rest: string } {
  const m = /^\/(ar|en)(\/.*)?$/i.exec(pathname);
  if (!m) return { lang: null, rest: pathname || "/" };
  return { lang: m[1]!.toLowerCase() as RouteLang, rest: m[2] || "/" };
}

/** `/ar/doctors/1?a=1` -> `/doctors/1?a=1`; `/ar` -> `/`; an unprefixed path is returned unchanged. Works on path + query + hash strings. */
export function stripLangPrefix(path: string): string {
  const m = /^\/(?:ar|en)(?=\/|\?|#|$)(.*)$/i.exec(path);
  if (!m) return path;
  const rest = m[1] ?? "";
  return rest.startsWith("/") ? rest : `/${rest}`;
}

/** Paths that are never language-prefixed: the OIDC callback (a registered redirect URI), the API and anything with a file extension (assets, build-id.json). */
export function isLangExempt(pathname: string): boolean {
  if (/^\/auth\/callback\/?$/.test(pathname)) return true; // unprefixed only: that is the registered redirect URI
  if (/^\/api(\/|$)/.test(pathname)) return true;
  return /\.[a-z0-9]{1,8}$/i.test(pathname.split("/").pop() ?? "");
}

/** `/doctors/1?a=1#b` + ar -> `/ar/doctors/1?a=1#b`; `/` -> `/ar`. Already-prefixed input is re-prefixed (never double-prefixed). Query string and hash pass through. */
export function prefixPath(path: string, lang: RouteLang): string {
  const cut = path.search(/[?#]/);
  const pathname = cut === -1 ? path : path.slice(0, cut);
  const tail = cut === -1 ? "" : path.slice(cut);
  const { rest } = splitLangPath(pathname.startsWith("/") ? pathname : `/${pathname}`);
  return `${rest === "/" ? `/${lang}` : `/${lang}${rest}`}${tail}`;
}

/** The same page in the other language, keeping the query string and hash. */
export function switchLangUrl(loc: Loc, lang: RouteLang): string {
  return `${prefixPath(loc.pathname, lang)}${loc.search ?? ""}${loc.hash ?? ""}`;
}

/** The language the visitor should see: explicit URL prefix, else the stored choice, else Arabic. */
export function resolveLang(pathname: string, stored: string | null | undefined): RouteLang {
  const { lang } = splitLangPath(pathname);
  if (lang) return lang;
  return isRouteLang(stored) ? stored : DEFAULT_LANG;
}

/**
 * Where an unprefixed URL must go (client-side `replace`), or null when it is already prefixed / exempt.
 * `/` -> `/{stored|ar}`, `/doctors/1?x=1#y` -> `/{stored|ar}/doctors/1?x=1#y`. Legacy `/:locale/:cc/...` URLs are already prefixed and untouched.
 */
export function langRedirect(loc: Loc, stored: string | null | undefined): string | null {
  if (splitLangPath(loc.pathname).lang || isLangExempt(loc.pathname)) return null;
  return switchLangUrl(loc, resolveLang(loc.pathname, stored));
}

// ---- storage (every access wrapped: private mode, blocked cookies and SSR must never throw) ----
export function readStoredLang(win: Pick<Window, "localStorage" | "document"> | undefined = typeof window === "undefined" ? undefined : window): RouteLang | null {
  if (!win) return null;
  try { const v = win.localStorage.getItem(LANG_STORAGE_KEY); if (isRouteLang(v)) return v; } catch { /* storage blocked */ }
  try { const m = new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=(ar|en)(?:;|$)`).exec(win.document.cookie); if (m) return m[1] as RouteLang; } catch { /* cookies blocked */ }
  return null;
}

export function storeLang(lang: RouteLang, win: Pick<Window, "localStorage" | "document" | "location"> | undefined = typeof window === "undefined" ? undefined : window): void {
  if (!win) return;
  try { win.localStorage.setItem(LANG_STORAGE_KEY, lang); } catch { /* storage blocked */ }
  try { win.document.cookie = `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax${win.location.protocol === "https:" ? "; Secure" : ""}`; } catch { /* cookies blocked */ }
}

/** The language for the very first render (i18n init): URL prefix, else stored, else Arabic. */
export function initialLang(win: Window | undefined = typeof window === "undefined" ? undefined : window): RouteLang {
  return resolveLang(win?.location.pathname ?? "/", readStoredLang(win));
}
