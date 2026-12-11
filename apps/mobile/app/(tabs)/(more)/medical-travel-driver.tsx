import { useTranslation } from "react-i18next";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState, UnavailableState } from "@/components/states";
import { Badge, Banner, Button, Card, Row, Screen, T } from "@/components/ui";
import { formatDayLong, formatTime } from "@/lib/format";
import { useDriverAgencies, useDriverTasks, useDriverUpdate } from "@/modules/medical-travel/api";

const NEXT = ["EN_ROUTE", "ON_BOARD", "COMPLETED"] as const;
const KNOWN = ["ASSIGNED", "EN_ROUTE", "ON_BOARD", "COMPLETED"];

function Body() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const agencies = useDriverAgencies(true);
  const tasks = useDriverTasks(agencies.data ?? []);
  const update = useDriverUpdate();
  const error = agencies.error ?? tasks.error;
  const off = error instanceof ApiError && error.isFeatureDisabled;
  const status = (s: string) => (KNOWN.includes(s) ? t(`medicalTravel.driver.status.${s}`) : t("medicalTravel.status.OTHER"));
  return (
    <Screen testID="driver" style={{ gap: 12 }}>
      {agencies.isLoading || tasks.isLoading ? <LoadingState /> : off ? <UnavailableState featureKey={(error as ApiError).featureKey} /> : error ? <ErrorState error={error} onRetry={() => void agencies.refetch()} />
        : agencies.data?.length === 0 ? <T testID="driver-none">{t("medicalTravel.driver.notDriver")}</T>
        : !tasks.data?.length ? <T testID="driver-empty">{t("medicalTravel.driver.empty")}</T>
        : tasks.data.map((x) => (
          <Card key={x.id} testID={`task-${x.id}`} style={{ gap: 8 }}>
            <T variant="large" accessibilityRole="header">{x.traveller}</T>
            <Badge label={status(x.status)} />
            <T>{`${formatDayLong(x.startsAt, lang)} ${formatTime(x.startsAt, lang)}`}</T>
            <T>{t("medicalTravel.driver.route", { from: x.pickup, to: x.dropoff })}</T>
            <T variant="small" muted>{t("medicalTravel.driver.passengers", { count: x.passengers })}{x.flightRef ? ` · ${x.flightRef}` : ""}</T>
            {x.status !== "COMPLETED" ? (
              <Row gap={8} style={{ flexWrap: "wrap" }}>
                {NEXT.map((s) => <Button key={s} testID={`task-${x.id}-${s}`} variant="secondary" title={status(s)} disabled={update.isPending} onPress={() => update.mutate({ agencyId: x.agencyId, id: x.id, status: s })} />)}
              </Row>
            ) : null}
          </Card>
        ))}
      {update.isError ? <Banner testID="driver-error" tone="danger" body={t("medicalTravel.driver.failed")} /> : null}
    </Screen>
  );
}
export default function DriverScreen() {
  return <RequireAuth><Body /></RequireAuth>;
}
