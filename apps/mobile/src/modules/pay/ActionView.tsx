import { Share, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useTranslation } from "react-i18next";
import { QrCode } from "@/components/feature";
import { Banner, Button, Card, Row, T } from "@/components/ui";
import { formatDayLong, formatTime } from "@/lib/format";
import { planUiStep, type CheckoutAction } from "./contract";
import { formatMinor } from "./money";

/** Supported in-app SDKs. None is bundled in this build: a `mobile_sdk_init` or `embedded` action fails safely and the patient picks another method. */
export const SUPPORTED_SDKS: readonly string[] = [];

/**
 * Renders one standard checkout action. Whatever the patient does here, the screen only trusts the intent status read again from the server
 * (`onReturn` triggers that); a provider return URL is never proof of payment.
 */
export default function ActionView({ action, onReturn, onChooseAnother }: { action: CheckoutAction; onReturn: () => void; onChooseAnother: () => void }) {
  const { t, i18n } = useTranslation(); const lang = i18n.language; const ar = lang.startsWith("ar");
  const step = planUiStep(action);
  const until = (iso?: string) => (iso ? t("pay.action.expires", { when: `${formatDayLong(iso, lang)} ${formatTime(iso, lang)}` }) : null);
  const open = async (url: string) => { try { await WebBrowser.openAuthSessionAsync(url); } catch { /* closed */ } onReturn(); };
  switch (step.kind) {
    case "navigate": return (
      <Card testID="pay-action-redirect" style={{ gap: 10 }}>
        <T>{action.type === "auth_challenge" ? t("pay.action.challenge") : t("pay.action.redirect")}</T>
        <Button testID="pay-action-open" icon="lock" title={action.type === "auth_challenge" ? t("pay.action.verify") : t("pay.action.continue")} onPress={() => void open(step.url)} />
      </Card>);
    case "post_form": return <Unsupported testID="pay-action-unsupported" onChooseAnother={onChooseAnother} />;
    case "start_sdk": case "mount_embedded": return SUPPORTED_SDKS.includes(step.kind === "start_sdk" ? step.sdk : "embedded") ? null : <Unsupported testID="pay-action-unsupported" onChooseAnother={onChooseAnother} />;
    case "show_qr": return (
      <Card testID="pay-action-qr" style={{ gap: 10, alignItems: "center" }}>
        <T style={{ textAlign: "center" }}>{step.isBankAppQr ? t("pay.action.qrBank") : t("pay.action.qrLink")}</T>
        <QrCode value={step.content} label={t("pay.action.qrA11y")} />
        {until((action as { expiresAt?: string }).expiresAt) ? <T variant="small" muted>{until((action as { expiresAt?: string }).expiresAt)}</T> : null}
        <T variant="small" muted style={{ textAlign: "center" }}>{t("pay.action.waiting")}</T>
      </Card>);
    case "show_reference": return (
      <Card testID={step.bank ? "pay-action-bank" : "pay-action-cash"} style={{ gap: 8 }}>
        <T variant="h2">{step.bank ? t("pay.action.bankTitle") : t("pay.action.cashTitle")}</T>
        <T>{ar ? step.instructions.ar : step.instructions.en}</T>
        <Row style={{ justifyContent: "space-between" }}><T muted>{t("pay.action.reference")}</T><T weight="semibold" forceLatin selectable testID="pay-reference">{step.reference}</T></Row>
        <Row style={{ justifyContent: "space-between" }}><T muted>{t("pay.action.amount")}</T><T weight="semibold" testID="pay-amount">{formatMinor(step.amountMinor, step.currency, lang)}</T></Row>
        {step.bank?.beneficiaryLabel ? <Row style={{ justifyContent: "space-between" }}><T muted>{t("pay.action.beneficiary")}</T><T>{step.bank.beneficiaryLabel}</T></Row> : null}
        {step.bank?.bankName ? <Row style={{ justifyContent: "space-between" }}><T muted>{t("pay.action.bank")}</T><T>{step.bank.bankName}</T></Row> : null}
        {step.bank?.accountMasked ? <Row style={{ justifyContent: "space-between" }}><T muted>{t("pay.action.account")}</T><T forceLatin>{step.bank.accountMasked}</T></Row> : null}
        {until(step.expiresAt) ? <T variant="small" muted>{until(step.expiresAt)}</T> : null}
        <Button small variant="secondary" icon="file" testID="pay-share-reference" title={t("pay.action.share")} onPress={() => void Share.share({ message: `${t("pay.action.reference")}: ${step.reference}` }).catch(() => undefined)} />
        <T variant="small" muted>{t("pay.action.waiting")}</T>
      </Card>);
    case "wait_terminal": case "poll": return (
      <Card testID="pay-action-pending" style={{ gap: 6 }}>
        <T weight="semibold">{t("pay.status.PROCESSING")}</T>
        <T variant="small" muted>{action.type === "pending" && action.instructions ? (ar ? action.instructions.ar : action.instructions.en) : t("pay.action.pending")}</T>
      </Card>);
    case "invalid":
      // An action type this app does not know yet (a newer server): show it as pending and keep reading the state. A malformed known action
      // (an http redirect, a server secret) is refused and the patient chooses another method.
      return step.errors.includes("unknown action type") ? <Card testID="pay-action-pending" style={{ gap: 6 }}><T weight="semibold">{t("pay.status.PROCESSING")}</T><T variant="small" muted>{t("pay.action.pending")}</T></Card> : <Unsupported testID="pay-action-invalid" onChooseAnother={onChooseAnother} />;
    case "done": return null;
  }
}

function Unsupported({ testID, onChooseAnother }: { testID: string; onChooseAnother: () => void }) {
  const { t } = useTranslation();
  return <View style={{ gap: 8 }}><Banner testID={testID} tone="warning" body={t("pay.action.unsupported")} /><Button variant="secondary" title={t("pay.chooseAnother")} onPress={onChooseAnother} testID="pay-choose-another" /></View>;
}
