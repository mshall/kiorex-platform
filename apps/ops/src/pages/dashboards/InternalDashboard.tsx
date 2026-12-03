import { useTranslation } from "react-i18next";
import { Card, Figures, Rows, num } from "@/components/dash/Dash";
import { useInternalDashboard, type Brand, type Figure, type Section } from "@/api/internal";

/**
 * One renderer for every department dashboard (operations, marketing, sales, finance, legal, hr, support, access-review) of both brands.
 * The API returns aggregates only (no patient data); a source that does not exist yet comes back as `not_built` and is said plainly here, never shown as zero.
 */
export default function InternalDashboard({ dashKey, brand }: { dashKey: string; brand: Brand }) {
  const { t } = useTranslation();
  const q = useInternalDashboard(dashKey, brand);
  const sections = q.data?.sections ?? [];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-testid={`dashboard-${dashKey}`} data-brand={brand}>
      {q.isLoading || q.error ? <Card id={`${dashKey}-state`} title={t(`internal.dashboards.${dashKey}`)} q={[q]} /> : null}
      {sections.map((s) => <SectionCard key={s.id} s={s} />)}
      {q.data && <p className="text-xs text-muted-foreground lg:col-span-2" data-testid="dash-audited">{t("internal.auditedNote")}</p>}
    </div>
  );
}

function SectionCard({ s }: { s: Section }) {
  const { t } = useTranslation(); const label = useFigureLabel(); const value = useFigureValue();
  return (
    <Card id={s.id} title={t(`internal.sections.${s.id}.title`, { defaultValue: s.id })} hint={t(`internal.sections.${s.id}.hint`, { defaultValue: "" }) || undefined} to={s.state === "not_built" ? undefined : s.to}>
      {s.state === "not_built" ? (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground" data-testid={`not-built-${s.id}`}>{t("internal.notBuilt")}</p>
      ) : (
        <>
          {s.figures.length > 0 ? <Figures items={s.figures.map((f) => ({ label: label(f.key), value: value(f), tone: f.tone, testid: `fig-${s.id}-${f.key}` }))} /> : !s.rows?.length && <p className="text-sm text-muted-foreground">{t("internal.nothingYet")}</p>}
          {s.rows && <Rows testid={`rows-${s.id}`} empty={t("internal.nothingYet")} rows={s.rows.map((r) => ({ key: r.key, primary: t(`internal.checklist.${r.primary}`, { defaultValue: r.primary }), secondary: r.secondary === "manual" ? t("internal.manual") : r.secondary, end: r.end }))} />}
        </>
      )}
    </Card>
  );
}

/** `status:LIVE`, `collection:PENDING:EGP`, `role:marketing`, `dept:sales` and plain keys like `open` all get a readable EN/AR label. */
function useFigureLabel() {
  const { t } = useTranslation();
  return (key: string): string => {
    const direct = t(`internal.figures.${key}`, { defaultValue: "" });
    if (direct) return direct;
    const [head, ...rest] = key.split(":");
    if (head === "role") return t(`roleHome.roles.${rest[0]}`, { defaultValue: rest[0] });
    const prefix = t(`internal.prefix.${head}`, { defaultValue: head });
    return rest.length ? `${prefix} · ${rest.map((r) => t(`internal.values.${r}`, { defaultValue: r })).join(" · ")}` : prefix;
  };
}
function useFigureValue() {
  const { t, i18n } = useTranslation();
  return (f: Figure) => {
    if (f.value === null || f.value === undefined) return t("internal.noData");
    if (typeof f.value === "string") return t(`internal.values.${f.value}`, { defaultValue: f.value });
    if (f.unit === "minor") return new Intl.NumberFormat(i18n.language === "ar" ? "ar-EG-u-nu-latn" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(f.value / 100);
    if (f.unit === "percent") return `${num(f.value)}%`;
    if (f.unit === "days") return t("internal.days", { count: f.value });
    return num(f.value);
  };
}
