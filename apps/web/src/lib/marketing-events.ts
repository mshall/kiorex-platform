/**
 * Anonymous aggregate funnel events for MARKETING analytics (GA4/GTM), Depth Master section 15. A closed allowlist of event names and of
 * property names with enumerated values: anything else is dropped, never "cleaned". No name, contact detail, clinical attribute, free text,
 * search term, document link, provider or patient identifier can be expressed here, and a page URL is reduced to its path with identifier-like
 * segments masked. The first-party stream (lib/growth.ts) and the product analytics (lib/analytics.ts) have their own allowlists; this one is the
 * only gate in front of a third-party tag. Nothing is sent unless analytics consent is on record and the tag has loaded.
 */
export const MARKETING_EVENTS = ["home_viewed", "search_started", "results_viewed", "provider_viewed", "booking_started", "booking_confirmed", "waitlist_optin", "app_download_clicked", "business_link_clicked", "join_started"] as const;
export type MarketingEvent = (typeof MARKETING_EVENTS)[number];

/** Property name -> the only values that may be sent. */
export const MARKETING_PROPS: Readonly<Record<string, readonly string[]>> = {
  surface: ["home", "search", "provider", "booking", "services", "join", "help"],
  locale: ["ar", "en"],
  platform: ["web"],
  variant: ["A", "B", "C"],
  market: ["EG"],
  care_type: ["DOCTORS", "PHYSIOTHERAPY", "HOME_NURSING", "LAB", "RADIOLOGY", "DENTAL", "PHARMACY"],
  result_bucket: ["0", "1-5", "6-20", "21+"],
  channel: ["organic", "provider_link", "qr", "widget", "referral", "paid"],
};

export interface MarketingPayload { event: string; [k: string]: string }

/** The payload to push, or null when the event is not allowlisted. Unknown properties and non-enumerated values are dropped. */
export function marketingPayload(name: string, props: Record<string, unknown> = {}): MarketingPayload | null {
  if (!(MARKETING_EVENTS as readonly string[]).includes(name)) return null;
  const out: MarketingPayload = { event: `kx_${name}` };
  for (const [k, v] of Object.entries(props)) {
    const allowed = MARKETING_PROPS[k];
    if (allowed && typeof v === "string" && allowed.includes(v)) out[k] = v;
  }
  return out;
}

export const bucket = (n: number): "0" | "1-5" | "6-20" | "21+" => (n <= 0 ? "0" : n <= 5 ? "1-5" : n <= 20 ? "6-20" : "21+");

const ID_SEGMENT = /^(?:[0-9a-f]{8}-[0-9a-f-]{27}|[A-Za-z0-9_-]{20,}|\d{4,})$/;
const ID_ROUTES = new Set(["doctors", "appointments", "records", "visit-status", "invite", "activate", "checkout", "survey", "review", "rate", "wallet", "payments", "care-plans", "providers", "professionals", "doctor", "clinic", "nurse", "pharmacy", "lab"]);

/** Origin and path only. The query string and fragment never leave the page (search terms and tokens live there); identifier-like or route-parameter segments become `:id`. */
export function scrubUrl(raw: string, base = "https://x.invalid"): string {
  let u: URL; try { u = new URL(raw, base); } catch { return ""; }
  const segs = u.pathname.split("/").filter(Boolean);
  const masked = segs.map((s, i) => (ID_SEGMENT.test(s) || (i > 0 && ID_ROUTES.has(segs[i - 1]!) && /\d/.test(s)) ? ":id" : s));
  const path = `/${masked.join("/")}`;
  return raw.startsWith("/") ? path : `${u.origin}${path === "/" ? "/" : path}`;
}

type W = Window & { dataLayer?: unknown[]; __kxAnalytics?: boolean };
/** Push an allowlisted event to the data layer; a no-op without a loaded tag (which itself needs consent). Never throws. */
export function pushMarketingEvent(name: MarketingEvent, props?: Record<string, unknown>, w: W = window as W): boolean {
  try {
    if (!w.__kxAnalytics || !w.dataLayer) return false;
    const p = marketingPayload(name, props); if (!p) return false;
    w.dataLayer.push(p); return true;
  } catch { return false; }
}
