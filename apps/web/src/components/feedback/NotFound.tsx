import { useTranslation } from "react-i18next";
import { EmptyState } from "@/components/states";

export function NotFoundState() {
  const { t } = useTranslation();
  return <EmptyState title={t("fb.form.err.notfound")} />;
}
