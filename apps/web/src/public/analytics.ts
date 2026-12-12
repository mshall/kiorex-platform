import { CONSENT_CHANGED_EVENT, readConsent, type StoredConsent } from "@/lib/consent";
import { scrubUrl } from "@/lib/marketing-events";

/**
 * Consent-gated analytics for the server-rendered public pages (Marketing SEO settings, section ANALYTICS). The server writes the ids as inert JSON
 * (`<script type="application/json" id="kx-analytics">`, production only) and opens the CSP for the Google tag origins only then. Nothing loads
 * unless the visitor has an analytics consent on record; a later "yes" loads it at once, a "no" never loads it. No advertising pixel is supported.
 * Google consent mode is set to granted for analytics only and denied for ads, and IP-level detail stays with Google's defaults (no user id is sent).
 */
export interface AnalyticsIds { ga4: string | null; gtm: string | null }
const GA4 = /^G-[A-Z0-9]{4,16}$/; const GTM = /^GTM-[A-Z0-9]{4,12}$/;

export function readIds(doc: Document = document): AnalyticsIds | null {
  try {
    const raw = doc.getElementById("kx-analytics")?.textContent; if (!raw) return null;
    const j = JSON.parse(raw) as { ga4?: unknown; gtm?: unknown };
    const ga4 = typeof j.ga4 === "string" && GA4.test(j.ga4) ? j.ga4 : null; const gtm = typeof j.gtm === "string" && GTM.test(j.gtm) ? j.gtm : null;
    return ga4 || gtm ? { ga4, gtm } : null;
  } catch { return null; }
}

type W = Window & { dataLayer?: unknown[]; __kxAnalytics?: boolean };
export function load(ids: AnalyticsIds, w: W = window as W, doc: Document = document): void {
  if (w.__kxAnalytics) return; w.__kxAnalytics = true;
  w.dataLayer = w.dataLayer ?? [];
  // gtag() as Google documents it, defined in our own bundle (the CSP allows no inline script)
  const gtag = (...args: unknown[]) => { w.dataLayer!.push(args); };
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
  const add = (src: string) => { const s = doc.createElement("script"); s.async = true; s.src = src; doc.head.appendChild(s); };
  if (ids.ga4) { gtag("js", new Date()); gtag("config", ids.ga4, {
      send_page_view: true,
      // page_location carries origin and path only (no query string, no fragment, identifier-like segments masked); the referrer likewise. No signals, no ad personalisation.
      page_location: scrubUrl(w.location?.href ?? ""), page_referrer: doc.referrer ? scrubUrl(doc.referrer) : undefined,
      allow_google_signals: false, allow_ad_personalization_signals: false,
    }); add(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ids.ga4)}`); }
  if (ids.gtm) { w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" }); add(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(ids.gtm)}`); }
}

/** Call once after hydration. */
export function startAnalytics(w: Window = window, doc: Document = document, consent: () => StoredConsent | null = readConsent): void {
  const ids = readIds(doc); if (!ids) return;
  if (consent()?.analytics) { load(ids, w as W, doc); return; }
  const on = (e: Event) => { const c = (e as CustomEvent<StoredConsent>).detail; if (c?.analytics) { w.removeEventListener(CONSENT_CHANGED_EVENT, on); load(ids, w as W, doc); } };
  w.addEventListener(CONSENT_CHANGED_EVENT, on);
}
