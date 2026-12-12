/** Section 04: the persistent, non-dismissible label for demo and test deployments. Mirrors the shared engine `demo-mode` (workspace). */
export type DeploymentMode = "INTERNAL_TEST" | "INVESTOR_DEMO" | "PUBLIC_PRELAUNCH" | "LIVE";
export const parseDeploymentMode = (v: string | undefined): DeploymentMode | null => {
  const s = (v ?? "").trim().toUpperCase().replace(/[- ]/g, "_");
  return s === "INTERNAL_TEST" || s === "INVESTOR_DEMO" || s === "PUBLIC_PRELAUNCH" || s === "LIVE" ? s : null;
};
const TEXT = {
  INVESTOR_DEMO: { ar: "نسخة تجريبية ببيانات وهمية. لا رسائل ولا مدفوعات ولا تقييمات حقيقية.", en: "Demo with synthetic data. No real messages, payments or reviews." },
  INTERNAL_TEST: { ar: "بيئة اختبار. لا تستخدم بيانات حقيقية.", en: "Test environment. Do not use real data." },
} as const;
/** Null when unset (today's behaviour) or when the mode needs no label. A value that is set but unrecognised shows the test label (fail closed). */
export function deploymentLabel(raw: string | undefined, lang: string): string | null {
  if (raw === undefined || raw.trim() === "") return null;
  const m = parseDeploymentMode(raw);
  if (m === "LIVE" || m === "PUBLIC_PRELAUNCH") return null;
  const t = TEXT[m ?? "INTERNAL_TEST"];
  return lang.startsWith("ar") ? t.ar : t.en;
}
