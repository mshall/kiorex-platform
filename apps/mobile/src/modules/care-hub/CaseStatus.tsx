import { useTranslation } from "react-i18next";
import { Badge, Row, T } from "@/components/ui";
import { formatDay } from "@/lib/format";
import type { Case } from "./api";

const TONE = { OPEN: "ink", IN_PROGRESS: "ink", AWAITING_APPROVAL: "ink", RESOLVED: "warning", VERIFIED: "success" } as const;

export function CaseStatus({ c }: { c: Case }) {
  const { t, i18n } = useTranslation();
  return (
    <Row gap={8} style={{ flexWrap: "wrap" }}>
      <Badge testID="case-status" tone={TONE[c.status as keyof typeof TONE] ?? "muted"} label={t(`careHub.cases.status.${c.status}`)} />
      {c.overdue ? <Badge tone="warning" label={t("careHub.cases.overdue")} /> : null}
      <T variant="caption" muted>{t("careHub.cases.due", { date: formatDay(c.resolveDueAt, i18n.language) })}</T>
    </Row>
  );
}
