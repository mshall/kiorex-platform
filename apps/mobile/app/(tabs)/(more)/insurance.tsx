import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RequireAuth } from "@/components/feature";
import { ErrorState, LoadingState } from "@/components/states";
import { Badge, Banner, Button, Card, Chip, Field, Row, Screen, T, useToast } from "@/components/ui";
import { useAddMembership, useEndMembership, useMemberships, type NewMembership } from "@/modules/insurance/api";

const RELATIONSHIPS: NewMembership["relationship"][] = ["SELF", "SPOUSE", "CHILD", "OTHER"];

function Body() {
  const { t } = useTranslation();
  const toast = useToast();
  const q = useMemberships();
  const add = useAddMembership();
  const end = useEndMembership();
  const [insurerName, setInsurer] = useState("");
  const [planName, setPlan] = useState("");
  const [memberNumber, setNumber] = useState("");
  const [relationship, setRelationship] = useState<NewMembership["relationship"]>("SELF");
  if (q.isLoading) return <LoadingState />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const save = () => add.mutate(
    { insurerName: insurerName.trim(), planName: planName.trim() || undefined, memberNumber: memberNumber.trim() || undefined, relationship, isPrimary: q.data.memberships.length === 0 },
    { onSuccess: () => { setInsurer(""); setPlan(""); setNumber(""); toast.show(t("insurance.saved")); }, onError: () => toast.show(t("states.errorTitle"), "error") },
  );
  return (
    <Screen testID="insurance" style={{ gap: 12 }}>
      <Banner tone="warning" body={t("insurance.disclaimer")} />
      {q.data.memberships.length === 0 ? <T muted testID="insurance-empty">{t("insurance.empty")}</T> : q.data.memberships.map((m) => (
        <Card key={m.id} testID={`membership-${m.id}`} style={{ gap: 6 }}>
          <Row style={{ justifyContent: "space-between" }}><T variant="h2" style={{ flex: 1 }}>{m.insurerName}</T>{m.isPrimary ? <Badge label={t("insurance.primary")} /> : null}</Row>
          {m.planName ? <T>{m.planName}</T> : null}
          {m.memberNumberLast4 ? <T style={{ writingDirection: "ltr" }}>•••• {m.memberNumberLast4}</T> : null}
          <T variant="small" muted>{t(`insurance.relationship.${m.relationship}`, { defaultValue: m.relationship })}</T>
          <Badge tone={m.coverage.displayAsApproved ? "success" : "muted"} label={t(m.coverage.displayAsApproved ? "insurance.verified" : "insurance.notVerified")} />
          <Button small variant="ghost" testID={`end-${m.id}`} title={t("insurance.remove")} onPress={() => end.mutate(m.id, { onError: () => toast.show(t("states.errorTitle"), "error") })} />
        </Card>
      ))}
      <Card style={{ gap: 10 }}>
        <T variant="h2" accessibilityRole="header">{t("insurance.add")}</T>
        <Field testID="insurer" label={t("insurance.insurer")} value={insurerName} onChangeText={setInsurer} maxLength={120} />
        <Field testID="plan" label={t("insurance.plan")} value={planName} onChangeText={setPlan} maxLength={120} />
        <Field testID="member-number" label={t("insurance.memberNumber")} value={memberNumber} onChangeText={setNumber} maxLength={64} autoComplete="off" autoCorrect={false} />
        <Row style={{ flexWrap: "wrap" }}>{RELATIONSHIPS.map((r) => <Chip key={r} testID={`rel-${r}`} label={t(`insurance.relationship.${r}`)} selected={relationship === r} onPress={() => setRelationship(r)} />)}</Row>
        <Button testID="insurance-save" title={t("insurance.save")} onPress={save} loading={add.isPending} disabled={!insurerName.trim()} />
      </Card>
    </Screen>
  );
}
export default function Insurance() { return <RequireAuth><Body /></RequireAuth>; }
