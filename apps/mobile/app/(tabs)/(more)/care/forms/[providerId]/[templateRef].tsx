import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme";
import { ApiError } from "@/api/errors";
import { RequireAuth } from "@/components/feature";
import { LoadingState } from "@/components/states";
import { Banner, Button, Card, Chip, Field, Row, Screen, T } from "@/components/ui";
import { usePatient } from "@/hooks/usePatient";
import { fieldError, formComplete, loc, useCareForm, useSubmitCareForm, type FormField } from "@/modules/care/api";
import { CareError } from "@/modules/care/CareParts";

type V = string | number | boolean | string[] | undefined;

function Control({ f, v, onChange, showError }: { f: FormField; v: V; onChange: (v: V) => void; showError: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const lang = i18n.language;
  const label = `${loc(lang, f.label, f.labelAr)}${f.required ? " *" : ""}`;
  const err = showError ? fieldError(f, v) : null;
  const errText = err === "REQUIRED" ? t("care.forms.required") : err === "RANGE" ? t("care.forms.range", { min: f.min ?? 0, max: f.max ?? 0 }) : null;
  const errLine = errText ? <T variant="small" color={colors.danger} accessibilityRole="alert">{errText}</T> : null;
  if (f.kind === "SCALE") {
    const values = Array.from({ length: (f.max ?? 10) - (f.min ?? 0) + 1 }, (_, i) => (f.min ?? 0) + i);
    return <Card testID={`care-field-${f.key}`} style={{ gap: 6 }}><T weight="semibold">{label}</T><Row gap={6} style={{ flexWrap: "wrap" }}>{values.map((n) => <Chip key={n} testID={`care-field-${f.key}-${n}`} label={String(n)} selected={v === n} onPress={() => onChange(n)} />)}</Row>{errLine}</Card>;
  }
  if (f.kind === "BOOLEAN") return <Card testID={`care-field-${f.key}`} style={{ gap: 6 }}><T weight="semibold">{label}</T><Row gap={8}>{[true, false].map((b) => <Chip key={String(b)} testID={`care-field-${f.key}-${b ? "yes" : "no"}`} label={t(b ? "care.forms.yes" : "care.forms.no")} selected={v === b} onPress={() => onChange(b)} />)}</Row>{errLine}</Card>;
  if (f.kind === "SINGLE" || f.kind === "MULTI") {
    const multi = f.kind === "MULTI"; const arr = Array.isArray(v) ? v : [];
    return <Card testID={`care-field-${f.key}`} style={{ gap: 6 }}><T weight="semibold">{label}</T>{multi ? <T variant="caption" muted>{t("care.forms.chooseAll")}</T> : null}
      <Row gap={8} style={{ flexWrap: "wrap" }}>{(f.options ?? []).map((o) => { const on = multi ? arr.includes(o.value) : v === o.value; return <Chip key={o.value} label={loc(lang, o.label, o.labelAr)} selected={on} onPress={() => onChange(multi ? (on ? arr.filter((x) => x !== o.value) : [...arr, o.value]) : o.value)} />; })}</Row>{errLine}</Card>;
  }
  return <Card style={{ gap: 4 }}><Field testID={`care-field-${f.key}`} label={label} value={v === undefined ? "" : String(v)} maxLength={f.maxLength} keyboardType={f.kind === "NUMBER" ? "decimal-pad" : "default"} onChangeText={(x) => onChange(f.kind === "NUMBER" ? (x === "" ? undefined : Number(x)) : x)} />{errLine}</Card>;
}

function Body({ providerId, templateRef }: { providerId: string; templateRef: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const router = useRouter();
  const { selected } = usePatient();
  const form = useCareForm(providerId, templateRef);
  const submit = useSubmitCareForm(providerId, templateRef);
  const [answers, setAnswers] = useState<Record<string, V>>({});
  const [signedName, setSignedName] = useState("");
  const [tried, setTried] = useState(false);
  const tp = form.data;
  if (form.isLoading) return <Screen><LoadingState /></Screen>;
  if (form.error || !tp) return <Screen><CareError error={form.error} /></Screen>;
  const serverField = submit.error instanceof ApiError && submit.error.code === "ANSWER_INVALID" ? String(submit.error.details?.field ?? "") : "";
  if (submit.isSuccess) return (
    <Screen testID="care-form-sent" style={{ gap: 12 }}>
      <T variant="h2" accessibilityRole="header">{loc(lang, tp.title, tp.titleAr)}</T>
      <Banner tone="success" body={t("care.forms.sent")} />
      {submit.data.score ? <T variant="h2" testID="care-form-score">{t("care.forms.score", { score: submit.data.score.score, max: submit.data.score.max })}</T> : null}
      <Button title={t("care.book.toCare")} onPress={() => router.replace("/care" as never)} />
    </Screen>
  );
  const ok = formComplete(tp, answers, signedName);
  return (
    <Screen testID="care-form" style={{ gap: 12 }}>
      <T variant="h2" accessibilityRole="header">{loc(lang, tp.title, tp.titleAr)}</T>
      {tp.fields.map((f) => <Control key={f.key} f={f} v={answers[f.key]} showError={tried || serverField === f.key} onChange={(v) => { setAnswers((a) => ({ ...a, [f.key]: v })); if (f.kind === "SIGNATURE") setSignedName(String(v ?? "")); }} />)}
      {tp.requiresSignature && !tp.fields.some((f) => f.kind === "SIGNATURE") ? <Field testID="care-sign" label={t("care.forms.signLabel")} value={signedName} onChangeText={setSignedName} autoComplete="name" /> : null}
      {tp.requiresSignature ? <T variant="small" muted>{t("care.forms.signHint")}</T> : null}
      {serverField ? <Banner tone="danger" testID="care-form-field-error" body={t("care.forms.answerError", { field: loc(lang, tp.fields.find((x) => x.key === serverField)?.label ?? serverField, tp.fields.find((x) => x.key === serverField)?.labelAr) })} /> : <CareError error={submit.error} />}
      <Button testID="care-form-submit" title={t("care.forms.submit")} loading={submit.isPending}
        onPress={() => { setTried(true); if (ok) submit.mutate({ version: tp.version, answers: Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== undefined && v !== "")) as Record<string, unknown>, ...(tp.requiresSignature ? { signedName } : {}), ...(selected?.dependantId ? { dependantId: selected.dependantId } : {}) }); }} />
    </Screen>
  );
}
export default function CareFormScreen() {
  const { providerId = "", templateRef = "" } = useLocalSearchParams<{ providerId: string; templateRef: string }>();
  return <RequireAuth><Body providerId={providerId} templateRef={templateRef} /></RequireAuth>;
}
