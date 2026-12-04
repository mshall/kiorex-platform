/**
 * Kiorly Pay threat 5, browser side: the page only links a payer to an https checkout (http only on localhost in development), never to a javascript:, data:
 * or credential-bearing URL, and, when this build lists hosts (VITE_PAY_REDIRECT_HOSTS, comma list, exact or "*.suffix"), only to those. The API applies the
 * full allow-list first (apps/api/src/pay/pay-redirect-allowlist.ts, in the payment orchestrator); this is the second line. Pure.
 */
export function safeCheckoutHref(url: string | null | undefined, listedHosts: string = String(import.meta.env?.VITE_PAY_REDIRECT_HOSTS ?? "")): string | null {
  if (!url) return null;
  let u: URL; try { u = new URL(url); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (u.username || u.password) return null;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return null;
  const hosts = listedHosts.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (!hosts.length || local) return u.toString();
  return hosts.some((h) => (h.startsWith("*.") ? host.endsWith(h.slice(1)) && host.length > h.length - 1 : host === h)) ? u.toString() : null;
}
