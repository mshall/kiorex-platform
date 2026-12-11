import { Alert } from "react-native";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { UseQueryResult } from "@tanstack/react-query";
import { ApiError } from "@/api/errors";
import { ErrorState, LoadingState } from "@/components/states";
import { T, useToast } from "@/components/ui";
import { useAct } from "./api";

/** Loading, failure (including "not enabled"), empty and data, in one place. */
export function Rows<D>({ q, empty, render }: { q: UseQueryResult<D[]>; empty: string; render: (row: D) => ReactNode }) {
  if (q.isLoading) return <LoadingState />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  return q.data.length ? <>{q.data.map(render)}</> : <T muted>{empty}</T>;
}

/** Every consequential action is confirmed first and reports its outcome. */
export function useConfirmedAct() {
  const { t } = useTranslation();
  const toast = useToast();
  const act = useAct();
  const run = (confirm: { title: string; body: string }, v: Parameters<typeof act.mutate>[0], done?: () => void) =>
    Alert.alert(confirm.title, confirm.body, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("surgery.confirm"), onPress: () => act.mutate(v, {
        onSuccess: () => { toast.show(t("surgery.sent")); done?.(); },
        onError: (e) => toast.show(e instanceof ApiError ? t(`surgery.error.${e.code}`, { defaultValue: t("states.errorTitle") }) : t("states.errorTitle"), "error"),
      }) },
    ]);
  return { run, busy: act.isPending };
}
