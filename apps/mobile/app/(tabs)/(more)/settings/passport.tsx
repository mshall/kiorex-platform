import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, View } from "react-native";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { useFamily } from "@/api/hooks";
import { useDecidePassport, useIssuePassport, usePassportPending, usePassportShares, useRevokeAllPassport, useRevokePassportShare, type PassportPurpose, type PassportToken } from "@/api/passport";
import { ErrorState, LoadingState } from "@/components/states";
import { Badge, Button, Card, Chip, Row, Screen, T } from "@/components/ui";
import { QrCode, RequireAuth } from "@/components/feature";

const REFRESH_BEFORE_S = 15;

/** The Kiorex Digital Health Passport: a dynamic QR (120 s, single use, no personal details inside), requests waiting for the patient, and who may see what. Same APIs as the web. */
function PassportBody() {
  const { t, i18n } = useTranslation();
  const family = useFamily(); const issue = useIssuePassport(); const shares = usePassportShares(); const pending = usePassportPending();
  const revokeShare = useRevokePassportShare(); const revokeAll = useRevokeAllPassport(); const decide = useDecidePassport();
  const [who, setWho] = useState("me"); const [purpose, setPurpose] = useState<PassportPurpose>("IDENTITY_SHARE");
  const [issued, setTok] = useState<PassportToken | null>(null); const [left, setLeft] = useState(0); const [running, setRunning] = useState(false); const [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false);
  const dependantId = who === "me" ? undefined : who;
  const nameOf = (id: string | null) => (id ? family.data?.find((f) => f.id === id)?.nameEn ?? family.data?.find((f) => f.id === id)?.nameAr ?? "" : "");

  const scanned = !!issued && !!shares.data?.events.some((e) => e.jti === issued.jti && (e.kind === "REDEEMED" || e.kind === "APPROVAL_REQUESTED"));
  const tok = scanned ? null : issued;

  const make = useCallback((over?: { purpose?: PassportPurpose; dependantId?: string }) => {
    if (busy.current) return; busy.current = true; setNotice(null);
    issue.mutate({ purpose: over?.purpose ?? purpose, dependantId: over && "dependantId" in over ? over.dependantId : dependantId }, { onSuccess: (r) => { setTok(r); setLeft(Math.max(0, Math.round((Date.parse(r.expiresAt) - Date.now()) / 1000))); }, onSettled: () => { busy.current = false; } });
  }, [issue, purpose, dependantId]);

  // the code is replaced shortly BEFORE it expires, so a dead code is never on screen while the screen is open
  useEffect(() => {
    if (!running || !tok) return;
    const id = setInterval(() => { const s = Math.max(0, Math.round((Date.parse(tok.expiresAt) - Date.now()) / 1000)); setLeft(s); if (s <= REFRESH_BEFORE_S) make(); }, 1000);
    return () => clearInterval(id);
  }, [running, tok, make]);

  const pickWho = (v: string) => { setWho(v); setTok(null); if (running) make({ dependantId: v === "me" ? undefined : v }); };
  const pickPurpose = (v: PassportPurpose) => { setPurpose(v); setTok(null); if (running) make({ purpose: v }); };
  const date = (iso: string) => new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const provider = (p: { providerName: string | null; providerProduct: string | null }) => p.providerName ?? (p.providerProduct ? t(`passport.product.${p.providerProduct}`) : t("passport.unknownProvider"));
  const members = useMemo(() => (family.data ?? []).map((f) => ({ id: f.id, name: f.nameEn ?? f.nameAr ?? "—" })), [family.data]);

  const fatal = [shares.error, pending.error].find((e) => e instanceof ApiError && e.isFeatureDisabled);
  if (fatal) return <Screen testID="passport"><ErrorState error={fatal} /></Screen>;

  const confirmRevokeAll = () => Alert.alert(t("passport.revokeAll"), t("passport.revokeAllConfirm"), [
    { text: t("passport.cancel"), style: "cancel" },
    { text: t("passport.revokeAll"), style: "destructive", onPress: () => revokeAll.mutate(undefined, { onSuccess: () => { setTok(null); setNotice(t("passport.revokeAllDone")); } }) },
  ]);

  return (
    <Screen testID="passport" style={{ gap: 12 }}>
      <T variant="small" muted>{t("passport.hint")}</T>
      <Card style={{ gap: 12 }}>
        {members.length > 0 ? (
          <View style={{ gap: 6 }}>
            <T variant="label" muted>{t("passport.forWho")}</T>
            <Row gap={8} style={{ flexWrap: "wrap" }}>
              <Chip testID="pp-who-me" label={t("passport.me")} selected={who === "me"} onPress={() => pickWho("me")} />
              {members.map((m) => <Chip key={m.id} testID={`pp-who-${m.id}`} label={m.name} selected={who === m.id} onPress={() => pickWho(m.id)} />)}
            </Row>
          </View>) : null}
        <View style={{ gap: 6 }}>
          <T variant="label" muted>{t("passport.purposeLabel")}</T>
          <Row gap={8} style={{ flexWrap: "wrap" }}>
            {(["IDENTITY_SHARE", "CHECK_IN"] as const).map((p) => <Chip key={p} testID={`pp-purpose-${p}`} label={t(`passport.purpose.${p}`)} selected={purpose === p} onPress={() => pickPurpose(p)} />)}
          </Row>
          <T variant="small" muted>{t(`passport.purposeHint.${purpose}`)}</T>
        </View>
        <View style={{ alignItems: "center", gap: 10 }} accessibilityLiveRegion="polite">
          {tok ? (
            <>
              <QrCode value={tok.token} size={232} label={t("passport.qrLabel")} />
              <T testID="pp-countdown" weight="semibold" accessibilityRole="timer">{left > 0 ? t("passport.expiresIn", { seconds: left }) : t("passport.expired")}</T>
              <T variant="caption" muted style={{ textAlign: "center" }}>{t("passport.hiddenNote")}</T>
              <Button testID="pp-refresh" variant="secondary" title={t("passport.refreshNow")} disabled={issue.isPending} onPress={() => make()} />
            </>
          ) : (
            <>
              {scanned ? <T testID="pp-scanned" style={{ textAlign: "center" }}>{t("passport.scanned")}</T> : null}
              <Button testID="pp-show" title={t("passport.show")} loading={issue.isPending} onPress={() => { setRunning(true); make(); }} />
              {issue.error && !(issue.error instanceof ApiError && issue.error.isFeatureDisabled) ? <T color="#B91C1C">{t("passport.error")}</T> : null}
              {issue.error instanceof ApiError && issue.error.isFeatureDisabled ? <ErrorState error={issue.error} /> : null}
            </>
          )}
        </View>
        <Row style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }} gap={8}>
          <T variant="caption" muted style={{ flex: 1 }}>{t("passport.revokeAllNote")}</T>
          <Button testID="pp-revoke-all" variant="secondary" title={t("passport.revokeAll")} disabled={revokeAll.isPending} onPress={confirmRevokeAll} />
        </Row>
        {notice ? <T testID="pp-notice" accessibilityLiveRegion="polite">{notice}</T> : null}
      </Card>

      <T variant="h2" accessibilityRole="header">{t("passport.pendingTitle")}</T>
      {pending.isLoading ? <LoadingState /> : !pending.data?.length ? <T variant="small" muted>{t("passport.pendingNone")}</T> : pending.data.map((a) => (
        <Card key={a.id} testID="pp-approval" style={{ gap: 8 }}>
          <Row gap={8} style={{ alignItems: "center", flexWrap: "wrap" }}><T weight="semibold">{provider(a)}</T><Badge label={t(`passport.product.${a.providerProduct}`)} /></Row>
          {a.dependantId ? <T variant="caption" muted>{t("passport.forDependant", { name: nameOf(a.dependantId) })}</T> : null}
          <T>{t("passport.pendingAsk", { name: provider(a) })}</T>
          {a.requestedFields.map((f) => <T key={f} testID={`pp-field-${f}`}>{`• ${t(`passport.field.${f}`)}`}</T>)}
          <Row gap={8}>
            <Button testID="pp-approve" title={t("passport.approve")} disabled={decide.isPending} onPress={() => decide.mutate({ id: a.id, decision: "approve" })} />
            <Button testID="pp-deny" variant="secondary" title={t("passport.deny")} disabled={decide.isPending} onPress={() => decide.mutate({ id: a.id, decision: "deny" })} />
          </Row>
        </Card>))}

      <T variant="h2" accessibilityRole="header">{t("passport.sharesTitle")}</T>
      {shares.isLoading ? <LoadingState /> : !shares.data?.grants.length ? <T variant="small" muted>{t("passport.sharesNone")}</T> : shares.data.grants.map((g) => (
        <Card key={g.id} testID="pp-grant" style={{ gap: 6 }}>
          <Row gap={8} style={{ alignItems: "center", flexWrap: "wrap" }}><T weight="semibold">{provider(g)}</T><Badge label={g.active ? t("passport.active") : g.revokedAt ? t("passport.revoked") : t("passport.expiredShare")} tone={g.active ? "success" : "ink"} /></Row>
          <T variant="small" muted>{g.fields.map((f) => t(`passport.field.${f}`)).join(" · ")}</T>
          <T variant="caption" muted>{t("passport.since", { date: date(g.grantedAt) })}{g.dependantId ? ` · ${t("passport.forDependant", { name: nameOf(g.dependantId) })}` : ""}</T>
          {g.active ? <Button testID="pp-revoke" variant="secondary" title={t("passport.revoke")} disabled={revokeShare.isPending} onPress={() => revokeShare.mutate(g.id)} /> : null}
        </Card>))}

      <T variant="h2" accessibilityRole="header">{t("passport.historyTitle")}</T>
      {!shares.data?.events.length ? <T variant="small" muted>{t("passport.historyNone")}</T> : shares.data.events.slice(0, 30).map((e) => (
        <Row key={e.id} testID="pp-event" style={{ justifyContent: "space-between", minHeight: 36, alignItems: "center" }} gap={8}>
          <T style={{ flex: 1 }}>{t(`passport.event.${e.kind}`, { defaultValue: e.kind })}{e.providerProduct ? ` · ${provider(e)}` : ""}</T>
          <T variant="caption" muted>{date(e.createdAt)}</T>
        </Row>))}
    </Screen>
  );
}

export default function Passport() { return <RequireAuth><PassportBody /></RequireAuth>; }
