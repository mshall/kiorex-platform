import { Switch } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Badge, Button, Card, Row, Screen, T, useToast } from "@/components/ui";
import { formatDay, formatTime } from "@/lib/format";
import { inboxTarget, useInbox, useMarkRead, useNotificationPrefs, useSetNotificationPref } from "@/modules/inbox/api";
import { useTheme } from "@/theme";

function Body() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const inbox = useInbox();
  const prefs = useNotificationPrefs();
  const mark = useMarkRead();
  const setPref = useSetNotificationPref();
  return (
    <Screen testID="notifications" style={{ gap: 12 }}>
      {inbox.isLoading ? <LoadingState /> : !inbox.data ? <ErrorState error={inbox.error} onRetry={() => void inbox.refetch()} /> : inbox.data.length === 0 ? (
        <EmptyState icon="bell" title={t("inbox.empty")} hint={t("inbox.emptyHint")} />
      ) : inbox.data.map((n) => {
        const to = inboxTarget(n);
        return (
          <Card key={n.id} testID={`notification-${n.id}`} style={{ gap: 6 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <T weight="semibold" style={{ flex: 1 }}>{t(`inbox.kind.${n.kind}`, { defaultValue: t("inbox.kind.OTHER") })}</T>
              {n.readAt ? null : <Badge label={t("inbox.new")} />}
            </Row>
            <T>{n.body}</T>
            <T variant="caption" muted>{formatDay(n.createdAt, lang)} · {formatTime(n.createdAt, lang)}</T>
            {to ? <Button small variant="secondary" testID={`open-${n.id}`} title={t("inbox.open")} onPress={() => { if (!n.readAt) mark.mutate(n.id); router.push(to as never); }} /> : null}
            {n.readAt ? null : <Button small variant="ghost" testID={`read-${n.id}`} title={t("inbox.markRead")} onPress={() => mark.mutate(n.id, { onError: () => toast.show(t("states.errorTitle"), "error") })} />}
          </Card>
        );
      })}
      {prefs.data?.length ? (
        <Card testID="notification-prefs" style={{ gap: 10 }}>
          <T variant="h2" accessibilityRole="header">{t("inbox.prefs")}</T>
          {prefs.data.map((p) => (
            <Row key={p.channel} style={{ justifyContent: "space-between", minHeight: 44 }}>
              <T style={{ flex: 1 }}>{t(`inbox.channel.${p.channel}`)}</T>
              <Switch testID={`pref-${p.channel}`} accessibilityLabel={t(`inbox.channel.${p.channel}`)} value={p.enabled} disabled={setPref.isPending}
                onValueChange={(enabled) => setPref.mutate({ channel: p.channel, enabled }, { onError: () => toast.show(t("states.errorTitle"), "error") })}
                trackColor={{ false: colors.borderStrong, true: colors.ink }} thumbColor={colors.surface} />
            </Row>
          ))}
          <T variant="caption" muted>{t("inbox.safety")}</T>
        </Card>
      ) : null}
    </Screen>
  );
}
export default function Notifications() { return <RequireAuth><Body /></RequireAuth>; }
