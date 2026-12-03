// Kiorly Pay checkout actions on the patient web (WS5, mandate section 24). The shapes are pay-contract 1.2.0 `CheckoutAction`; the screen renders the action
// and never branches on a provider. A redirect return is never proof of payment: the screen keeps asking the server (GET me/payments/:id) until the state is final.

export interface Instructions { en: string; ar: string }
export type CheckoutAction =
  | { type: "redirect"; url: string; method?: "GET" | "POST"; fields?: Record<string, string>; expiresAt?: string }
  | { type: "mobile_sdk_init"; sdk: string; payload: Record<string, string>; expiresAt?: string }
  | { type: "embedded"; clientSecret: string; publicKey?: string; scriptUrl?: string; expiresAt?: string }
  | { type: "qr"; kind: "PROVIDER" | "LINK"; content: string; expiresAt?: string }
  | { type: "cash_reference"; reference: string; expiresAt?: string; amountMinor: number; currency: string; instructions: Instructions }
  | { type: "bank_transfer"; reference: string; beneficiaryLabel?: string; accountMasked?: string; bankName?: string; amountMinor: number; currency: string; expiresAt?: string; instructions: Instructions }
  | { type: "auth_challenge"; url?: string; sdkPayload?: Record<string, string>; expiresAt?: string }
  | { type: "terminal"; terminalId: string; displayMessage?: Instructions }
  | { type: "pending"; pollAfterMs: number; instructions?: Instructions }
  | { type: "none" };

export type IntentState = "REQUIRES_METHOD" | "REQUIRES_ACTION" | "PROCESSING" | "AUTHORIZED" | "SUCCEEDED" | "PARTIALLY_REFUNDED" | "REFUNDED" | "CANCELED" | "FAILED" | "UNKNOWN";
export const METHOD_FAMILIES = ["card", "wallet", "cash_reference", "bank_transfer", "qr", "bnpl", "pos"] as const;
export type MethodFamily = (typeof METHOD_FAMILIES)[number];

const PENDING: CheckoutAction = { type: "pending", pollAfterMs: 5000 };
const str = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const int = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const instr = (v: unknown): v is Instructions => !!v && typeof v === "object" && str((v as Instructions).en) && str((v as Instructions).ar);
/** Only https leaves the site (http only for a local development host). */
export const safeUrl = (u: unknown): u is string => str(u) && (/^https:\/\/[^\s]+$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(u));

/**
 * Whatever the server sent, the screen gets an action it can render. An unknown or malformed action is treated as pending (keep asking the server), never as success and
 * never as a link to follow. A redirect or challenge to a non-https address is refused the same way.
 */
export function normaliseAction(a: unknown): CheckoutAction {
  if (!a || typeof a !== "object") return PENDING;
  const x = a as Record<string, unknown>;
  switch (x.type) {
    case "none": return { type: "none" };
    case "pending": return { type: "pending", pollAfterMs: int(x.pollAfterMs) && (x.pollAfterMs as number) >= 1000 ? Math.min(x.pollAfterMs as number, 60_000) : 5000, ...(instr(x.instructions) ? { instructions: x.instructions } : {}) };
    case "redirect": return safeUrl(x.url) ? { type: "redirect", url: x.url, method: x.method === "POST" ? "POST" : "GET", ...(x.fields && typeof x.fields === "object" ? { fields: x.fields as Record<string, string> } : {}), ...(str(x.expiresAt) ? { expiresAt: x.expiresAt } : {}) } : PENDING;
    case "qr": return str(x.content) ? { type: "qr", kind: x.kind === "LINK" ? "LINK" : "PROVIDER", content: x.content, ...(str(x.expiresAt) ? { expiresAt: x.expiresAt } : {}) } : PENDING;
    case "cash_reference": return str(x.reference) && int(x.amountMinor) && str(x.currency) && instr(x.instructions) ? (x as unknown as CheckoutAction) : PENDING;
    case "bank_transfer": return str(x.reference) && int(x.amountMinor) && str(x.currency) && instr(x.instructions) ? (x as unknown as CheckoutAction) : PENDING;
    case "auth_challenge": return x.url === undefined || safeUrl(x.url) ? { type: "auth_challenge", ...(safeUrl(x.url) ? { url: x.url } : {}), ...(x.sdkPayload && typeof x.sdkPayload === "object" ? { sdkPayload: x.sdkPayload as Record<string, string> } : {}), ...(str(x.expiresAt) ? { expiresAt: x.expiresAt } : {}) } : PENDING;
    case "mobile_sdk_init": return str(x.sdk) ? { type: "mobile_sdk_init", sdk: x.sdk, payload: (x.payload ?? {}) as Record<string, string>, ...(str(x.expiresAt) ? { expiresAt: x.expiresAt } : {}) } : PENDING;
    case "embedded": return str(x.clientSecret) ? { type: "embedded", clientSecret: x.clientSecret, ...(str(x.expiresAt) ? { expiresAt: x.expiresAt } : {}) } : PENDING;
    case "terminal": return str(x.terminalId) ? { type: "terminal", terminalId: x.terminalId, ...(instr(x.displayMessage) ? { displayMessage: x.displayMessage } : {}) } : PENDING;
    default: return PENDING;
  }
}

/** Final for the payer: nothing more to do here (refunds may still follow, shown separately). */
export const isFinalState = (s: string) => ["AUTHORIZED", "SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED", "CANCELED", "FAILED"].includes(s);
export const isPaidState = (s: string) => ["AUTHORIZED", "SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(s);
/** How soon to ask the server again: the action's own hint while pending, a steady 5 s while the payer acts elsewhere, never while final. */
export function pollDelayMs(state: string, action: CheckoutAction): number | false {
  if (isFinalState(state)) return false;
  if (state === "REQUIRES_METHOD") return false;
  if (action.type === "pending") return action.pollAfterMs;
  return 5000;
}
/** An expiry in the past means the payer must start again (the server decides; the screen only stops offering the action). */
export const expired = (a: CheckoutAction, now = Date.now()) => "expiresAt" in a && !!a.expiresAt && Date.parse(a.expiresAt) <= now;
/** Which language's instructions to show (the other language is never mixed in). */
export const pickInstructions = (i: Instructions | undefined, lang: string) => (i ? (lang.startsWith("ar") ? i.ar : i.en) : "");
/** Actions that cannot finish on the web (they need the app or a provider form the web does not host): the screen says so and keeps checking. */
export const webCannotComplete = (a: CheckoutAction) => a.type === "mobile_sdk_init" || a.type === "embedded" || (a.type === "auth_challenge" && !a.url);
