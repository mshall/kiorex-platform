import { useTranslation } from "react-i18next";
import { safeCheckoutHref } from "@/lib/safe-checkout";
import { toast } from "sonner";
import { Building2, Copy, ExternalLink, Hourglass, Landmark, MonitorSmartphone, QrCode, ReceiptText, ShieldCheck, Smartphone, TabletSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Row, StatusBanner } from "@/components/kit";
import { QrImage } from "@/components/QrImage";
import { expired, pickInstructions, type CheckoutAction } from "@/lib/checkoutAction";
import { formatDateTime, formatMinor } from "@/lib/format";

function CopyLine({ label, value, testId }: { label: string; value: string; testId: string }) {
  const { t } = useTranslation();
  const copy = async () => { try { await navigator.clipboard.writeText(value); toast.success(t("pay.copied")); } catch { toast.error(t("pay.copyFailed")); } };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <div className="min-w-0"><p className="text-sm text-muted-foreground">{label}</p><p className="kx-label-num break-all text-2xl font-semibold tracking-wider" dir="ltr" data-testid={testId}>{value}</p></div>
      <Button type="button" variant="outline" onClick={() => void copy()}><Copy aria-hidden="true" />{t("pay.copy")}<span className="sr-only">: {label}</span></Button>
    </div>
  );
}

function Expiry({ at }: { at?: string }) {
  const { t, i18n } = useTranslation();
  return at ? <p className="text-sm text-muted-foreground" data-testid="pay-expires">{t("pay.expiresAt", { when: formatDateTime(at, i18n.language) })}</p> : null;
}

/** A POST redirect (fields) is a real form submitted by the payer's click, so the browser goes to the provider with the fields the server gave. */
function RedirectButton({ a, label }: { a: Extract<CheckoutAction, { type: "redirect" }>; label: string }) {
  const { t } = useTranslation();
  // Kiorly Pay threat 5: only ever to a safe https checkout (the API has already checked the host against its allow-list)
  const url = safeCheckoutHref(a.url);
  if (!url) return <p className="text-sm text-destructive" role="alert" data-testid="pay-redirect-blocked">{t("pay.redirectBlocked")}</p>;
  if (a.method === "POST") {
    return (
      <form method="post" action={url} data-testid="pay-redirect-form">
        {Object.entries(a.fields ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <Button type="submit" size="lg" className="w-full sm:w-auto" data-testid="pay-redirect"><ExternalLink aria-hidden="true" />{label}</Button>
      </form>
    );
  }
  return <Button asChild size="lg" className="w-full sm:w-auto"><a href={url} data-testid="pay-redirect"><ExternalLink aria-hidden="true" />{label}</a></Button>;
}

/**
 * Renders one pay-contract checkout action. It never decides that the payment succeeded: the surrounding panel shows the server's state and keeps re-reading it.
 * Provider names never appear here; only the action's own data (reference, amount, instructions in the page language).
 */
export function CheckoutActionView({ action: a }: { action: CheckoutAction }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  if (a.type === "none") return null;
  if (expired(a)) return <StatusBanner tone="warning" icon={<Hourglass />} title={t("pay.expiredTitle")} data-testid="pay-action-expired"><p>{t("pay.expiredBody")}</p></StatusBanner>;
  switch (a.type) {
    case "redirect":
      return (
        <section className="space-y-3" data-testid="pay-action-redirect">
          <p className="text-sm text-muted-foreground">{t("pay.redirectHint")}</p>
          <RedirectButton a={a} label={t("pay.continueToPay")} />
          <Expiry at={a.expiresAt} />
        </section>
      );
    case "auth_challenge":
      return a.url ? (
        <section className="space-y-3" data-testid="pay-action-challenge">
          <StatusBanner tone="info" icon={<ShieldCheck />} title={t("pay.challengeTitle")}><p>{t("pay.challengeBody")}</p></StatusBanner>
          <Button asChild size="lg" className="w-full sm:w-auto"><a href={a.url} data-testid="pay-challenge"><ShieldCheck aria-hidden="true" />{t("pay.challengeCta")}</a></Button>
          <Expiry at={a.expiresAt} />
        </section>
      ) : <StatusBanner tone="info" icon={<Smartphone />} title={t("pay.appOnlyTitle")} data-testid="pay-action-app-only"><p>{t("pay.appOnlyBody")}</p></StatusBanner>;
    case "qr":
      return (
        <section className="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-start sm:text-start" data-testid="pay-action-qr">
          <QrImage value={a.content} size={200} alt={t("pay.qrAlt")} testId="pay-qr" />
          <div className="space-y-2"><p className="flex items-center gap-2 font-semibold"><QrCode className="h-5 w-5 text-ocean" aria-hidden="true" />{t("pay.qrTitle")}</p><p className="text-sm text-muted-foreground">{t(a.kind === "LINK" ? "pay.qrLinkHint" : "pay.qrHint")}</p>
            {a.kind === "LINK" && /^https:\/\//i.test(a.content) && <a className="text-sm font-medium text-ocean underline underline-offset-4" href={a.content} data-testid="pay-qr-link">{t("pay.qrOpenLink")}</a>}
            <Expiry at={a.expiresAt} /></div>
        </section>
      );
    case "cash_reference":
      return (
        <section className="space-y-3" data-testid="pay-action-cash">
          <p className="flex items-center gap-2 font-semibold"><ReceiptText className="h-5 w-5 text-ocean" aria-hidden="true" />{t("pay.cashTitle")}</p>
          <CopyLine label={t("pay.reference")} value={a.reference} testId="pay-cash-reference" />
          <dl><Row label={t("pay.amount")} strong>{formatMinor(a.amountMinor, lang, a.currency)}</Row></dl>
          <p className="text-sm">{pickInstructions(a.instructions, lang)}</p>
          <Expiry at={a.expiresAt} />
        </section>
      );
    case "bank_transfer":
      return (
        <section className="space-y-3" data-testid="pay-action-bank">
          <p className="flex items-center gap-2 font-semibold"><Landmark className="h-5 w-5 text-ocean" aria-hidden="true" />{t("pay.bankTitle")}</p>
          <CopyLine label={t("pay.transferReference")} value={a.reference} testId="pay-bank-reference" />
          <dl>
            {a.beneficiaryLabel && <Row label={t("pay.beneficiary")}><bdi>{a.beneficiaryLabel}</bdi></Row>}
            {a.bankName && <Row label={t("pay.bank")}><bdi>{a.bankName}</bdi></Row>}
            {a.accountMasked && <Row label={t("pay.account")}><span dir="ltr">{a.accountMasked}</span></Row>}
            <Row label={t("pay.amount")} strong>{formatMinor(a.amountMinor, lang, a.currency)}</Row>
          </dl>
          <p className="text-sm">{pickInstructions(a.instructions, lang)}</p>
          <Expiry at={a.expiresAt} />
        </section>
      );
    case "mobile_sdk_init":
      return <StatusBanner tone="info" icon={<TabletSmartphone />} title={t("pay.appOnlyTitle")} data-testid="pay-action-app-only"><p>{t("pay.appOnlyBody")}</p></StatusBanner>;
    case "embedded":
      return <StatusBanner tone="info" icon={<MonitorSmartphone />} title={t("pay.embeddedTitle")} data-testid="pay-action-embedded"><p>{t("pay.embeddedBody")}</p></StatusBanner>;
    case "terminal":
      return <StatusBanner tone="info" icon={<Building2 />} title={t("pay.terminalTitle")} data-testid="pay-action-terminal"><p>{a.displayMessage ? pickInstructions(a.displayMessage, lang) : t("pay.terminalBody")}</p></StatusBanner>;
    case "pending":
      return (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-info/30 bg-info-soft p-4 text-sm" data-testid="pay-action-pending">
          <Hourglass className="mt-0.5 h-5 w-5 shrink-0 animate-pulse text-info motion-reduce:animate-none" aria-hidden="true" />
          <div><p className="font-semibold">{t("pay.pendingTitle")}</p><p>{a.instructions ? pickInstructions(a.instructions, lang) : t("pay.pendingBody")}</p></div>
        </div>
      );
  }
}
