// Content Security Policy for the patient web app (Kiorly Pay threat 5, checkout script integrity; 4 Dec 2026).
//
// The app is one static document for every path (the CDN serves index.html or a prerendered first screen), and patients reach checkout and payment by navigating
// inside it. A header added on /checkout or /payments only would therefore not cover them: the policy belongs to the document itself. It is written at build time as a
// <meta http-equiv> in index.html and in every prerendered file, so it travels with the exact build on any host (CDN, vite preview).
//
// Scripts: only this origin, plus the exact hash of each inline script of that document (static hosting cannot mint a per-request nonce; a hash is the static
// equivalent and is recomputed on every build). No 'unsafe-inline', no 'unsafe-eval', no inline event handlers. The one optional third-party script, the map's
// right-to-left text plugin (VITE_MAP_RTL_TEXT_PLUGIN_URL), is allowed by its exact URL only. frame-ancestors cannot be set from a meta tag: the CDN's response
// headers policy keeps the frame ban (X-Frame-Options DENY).
import { createHash } from "node:crypto";

const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
const origin = (u) => { try { return u ? new URL(u).origin : null; } catch { return null; } };
const exactUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? `${x.origin}${x.pathname}` : null; } catch { return null; } };

/** sha256 source expressions of every inline script in the document, exactly as the browser hashes them (the text between the tags). */
export function inlineScriptHashes(html) {
  return [...html.matchAll(INLINE_SCRIPT)].filter((m) => !/type=["']?(application\/ld\+json|application\/json)/i.test(m[1])).map((m) => `'sha256-${createHash("sha256").update(m[2], "utf8").digest("base64")}'`);
}

/** The policy for one document. `env` supplies the build's own origins (Passport, map style and tiles); unknown or malformed values are simply not listed. */
export function cspFor(html, env = {}) {
  const hashes = [...new Set(inlineScriptHashes(html))];
  const rtl = exactUrl(env.VITE_MAP_RTL_TEXT_PLUGIN_URL);
  const connect = [...new Set([env.VITE_OIDC_AUTHORITY, env.VITE_MAP_STYLE_URL, env.VITE_MAP_TILES_URL, env.VITE_AMAZON_LOCATION_STYLE_URL].map(origin).filter(Boolean))];
  const d = {
    "default-src": ["'self'"],
    "script-src": ["'self'", ...hashes, ...(rtl ? [rtl] : [])],
    "script-src-attr": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "connect-src": ["'self'", ...connect, "https:", "wss:"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:"],
    "style-src": ["'self'", "'unsafe-inline'"], // style attributes from the UI kit; styles cannot run code
    "worker-src": ["'self'", "blob:"], // the map renders in a blob worker
    "frame-src": ["'self'", "https:"], // the clinic-owned video visit
    "form-action": ["'self'", "https:"], // a provider's POST redirect (pay-contract CheckoutAction redirect with method POST) leaves for its https page
    "manifest-src": ["'self'"],
  };
  return Object.entries(d).map(([k, v]) => `${k} ${v.join(" ")}`).join("; ");
}

/** The document with its policy as the first thing in <head> after the charset (before any script), replacing an older one. */
export function withCsp(html, env = {}) {
  const clean = html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/i, "");
  const meta = `<meta http-equiv="Content-Security-Policy" content="${cspFor(clean, env).replace(/"/g, "&quot;")}" />`;
  return /<meta charset="[^"]*"\s*\/?>/i.test(clean) ? clean.replace(/(<meta charset="[^"]*"\s*\/?>)/i, `$1\n    ${meta}`) : clean.replace(/<head>/i, `<head>\n    ${meta}`);
}

/** Problems a built document must not have: used by scripts/check-csp.mjs after every build and by the unit test. */
export function cspProblems(html, selfOrigin = "") {
  const out = [];
  const m = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/i.exec(html);
  if (!m) return ["no Content-Security-Policy meta"];
  const policy = m[1].replace(/&quot;/g, '"');
  const scriptSrc = (/(?:^|;\s*)script-src ([^;]*)/.exec(policy)?.[1] ?? "").split(/\s+/);
  if (scriptSrc.some((s) => /unsafe-inline|unsafe-eval|^\*$|^https?:$|^data:$|^blob:$/.test(s))) out.push(`script-src is not strict: ${scriptSrc.join(" ")}`);
  if (!/object-src 'none'/.test(policy)) out.push("object-src is not 'none'");
  if (!/script-src-attr 'none'/.test(policy)) out.push("inline event handlers are not banned");
  const firstScript = html.search(/<script/i);
  if (firstScript >= 0 && firstScript < m.index) out.push("a script comes before the policy");
  for (const h of inlineScriptHashes(html)) if (!scriptSrc.includes(h)) out.push(`inline script ${h} is not allowed by the policy`);
  for (const t of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi)) {
    const src = t[1]; const tag = t[0];
    const thirdParty = /^https?:\/\//i.test(src) && !(selfOrigin && src.startsWith(selfOrigin));
    if (thirdParty && !(/\bintegrity="sha(256|384|512)-/.test(tag) && /\bcrossorigin=/.test(tag))) out.push(`third-party script without Subresource Integrity: ${src}`);
    if (thirdParty && !scriptSrc.some((s) => s !== "'self'" && src.startsWith(s))) out.push(`third-party script origin not in script-src: ${src}`);
  }
  if (/\son[a-z]+\s*=\s*["']/i.test(html.replace(/<script[\s\S]*?<\/script>/gi, ""))) out.push("an inline event handler attribute is present");
  return out;
}
