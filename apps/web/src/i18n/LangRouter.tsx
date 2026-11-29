import { useEffect, useState, type ReactNode } from "react";
import { BrowserRouter, useLocation } from "react-router-dom";
import i18n from "@/i18n";
import { applyLangHead } from "./langHead";
import { isLangExempt, langRedirect, prefixPath, readStoredLang, resolveLang, splitLangPath, storeLang, switchLangUrl, toRouteLang, type RouteLang } from "./langRoute";

export const LANG_SYNC_EVENT = "kx-lang-sync";

/**
 * Runs BEFORE the first render (main.tsx): an explicit /ar|/en prefix is stored as the visitor's choice; an unprefixed URL is replaced (not pushed, so Back
 * never loops) by the same URL under the stored language, else Arabic. /auth/callback is left alone (registered redirect URI).
 */
export function bootstrapLangUrl(win: Window = window): void {
  const { pathname, search, hash } = win.location;
  const explicit = splitLangPath(pathname).lang;
  if (explicit) { storeLang(explicit, win); return; }
  const to = langRedirect({ pathname, search, hash }, readStoredLang(win));
  if (to) win.history.replaceState(win.history.state, "", to);
}

/** After a flow that ran on an unprefixed URL (the OIDC callback) hands over to the app: replace the URL by its prefixed twin and re-point the router. */
export function enterLangApp(path: string): void {
  window.history.replaceState(window.history.state, "", prefixPath(path, resolveLang(window.location.pathname, readStoredLang())));
  window.dispatchEvent(new Event(LANG_SYNC_EVENT));
}

/** Absolute URL of an in-app path in the CURRENT language (payment return URLs, copied links). */
export function appUrl(path: string): string {
  return `${window.location.origin}${prefixPath(path, resolveLang(window.location.pathname, readStoredLang()))}`;
}

/** The router-relative path (no language prefix) of the current location: what is safe to store as a post-login return target. */
export function appPathNow(): string {
  const { pathname, search } = window.location;
  return `${splitLangPath(pathname).rest}${search}`;
}

interface State { lang: RouteLang; exempt: boolean }
const read = (): State => ({ lang: resolveLang(window.location.pathname, readStoredLang()), exempt: isLangExempt(window.location.pathname) });

/** Keeps canonical, og:url, og:locale, hreflang and html lang/dir in step with every client-side navigation. */
function HeadSync({ lang }: { lang: RouteLang }) {
  const { pathname } = useLocation(); // router-relative; the head helper only needs the page, the prefix is added per language
  useEffect(() => { applyLangHead(lang, { pathname: prefixPath(pathname, lang) }); }, [lang, pathname]);
  return null;
}

/**
 * BrowserRouter whose basename is the language segment, so every <Link>, navigate() and NavLink in the app keeps the prefix with no per-call change.
 * Changing language (the toggle, Welcome, Account, or the Back button across a language boundary) rewrites the URL to the same page in the other language
 * (query string and hash kept) and remounts the router under the new basename.
 */
export function LangBrowserRouter({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<State>(read);

  useEffect(() => {
    const sync = () => {
      const urlLang = splitLangPath(window.location.pathname).lang;
      if (urlLang && toRouteLang(i18n.language) !== urlLang) void i18n.changeLanguage(urlLang); // popstate/link into the other language
      setSt((p) => { const n = read(); return n.lang === p.lang && n.exempt === p.exempt ? p : n; });
    };
    const onLang = (l: string) => {
      const lang = toRouteLang(l);
      const { pathname, search, hash } = window.location;
      const urlLang = splitLangPath(pathname).lang;
      if (urlLang && urlLang !== lang) window.history.pushState(window.history.state, "", switchLangUrl({ pathname, search, hash }, lang));
      sync();
    };
    window.addEventListener("popstate", sync);
    window.addEventListener(LANG_SYNC_EVENT, sync);
    i18n.on("languageChanged", onLang);
    sync();
    return () => { window.removeEventListener("popstate", sync); window.removeEventListener(LANG_SYNC_EVENT, sync); i18n.off("languageChanged", onLang); };
  }, []);

  return <BrowserRouter key={st.exempt ? "exempt" : st.lang} basename={st.exempt ? undefined : `/${st.lang}`}><HeadSync lang={st.lang} />{children}</BrowserRouter>;
}
