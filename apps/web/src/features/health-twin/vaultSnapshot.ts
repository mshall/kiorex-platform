/* Maps the patient's own record vault (already authorized by GET /me/vault) into the Health Twin snapshot (E51).
   One person per snapshot: family members are never mixed. A vault entry carries no coded anatomy, so nothing is
   painted on the body and structures read "Not assessed". */
import {
  SNAPSHOT_SCHEMA_VERSION,
  type CapabilityId,
  type CapabilityState,
  type PatientHealthSnapshot,
} from "@kiorex/health-twin/contracts";
import type { VaultItem } from "@/api/services";

export interface VaultSources {
  /** The person shown: the account holder or one family member. */
  person: { id: string; name: string };
  /** `undefined` for the account holder. */
  dependantId: string | undefined;
  /** Absent when the request failed: reported as an error, never as an empty record. */
  items: VaultItem[] | undefined;
  locale: "en" | "ar";
  now: string;
}

const KIND = {
  en: { VISIT_SUMMARY: "Visit summary", PRESCRIPTION: "Prescription", LAB_RESULT: "Lab result", UPLOAD: "Uploaded record", CANCELLED: "cancelled", SUPERSEDED: "replaced" },
  ar: { VISIT_SUMMARY: "ملخص زيارة", PRESCRIPTION: "وصفة طبية", LAB_RESULT: "نتيجة تحليل", UPLOAD: "سجل مرفوع", CANCELLED: "ملغاة", SUPERSEDED: "مستبدلة" },
};
const SOURCE = { CLINIC: "Clinic", LAB: "Lab", PATIENT: "Patient" } as const;

export function vaultSnapshot(s: VaultSources): PatientHealthSnapshot {
  const t = KIND[s.locale];
  // the Passport account is the patient's own record boundary
  const scoped = { tenantId: "kiorex-passport", patientId: s.person.id };
  const timeline = (s.items ?? [])
    .filter((i) => (i.dependantId ?? undefined) === s.dependantId)
    .map((i) => ({
      ...scoped,
      recordType: i.kind.toLowerCase(),
      recordId: i.id,
      sourceSystem: SOURCE[i.source],
      effectiveAt: i.signedAt ?? i.createdAt,
      recordedAt: i.createdAt,
      verification: i.source === "PATIENT" ? ("patient_reported" as const) : undefined,
      kind: i.kind.toLowerCase(),
      title: [t[i.kind], i.title, i.rxState ? t[i.rxState] : null].filter(Boolean).join(" · "),
    }))
    .sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt));

  const unavailable: CapabilityState = "unavailable";
  const capabilities: Record<CapabilityId, CapabilityState> = {
    profile: "ok",
    timeline: s.items === undefined ? "error" : timeline.length ? "ok" : "empty",
    vitals: unavailable,
    conditions: unavailable,
    allergies: unavailable,
    medications: unavailable,
    labs: unavailable,
    imaging: unavailable,
    procedures: unavailable,
    dental: unavailable,
    nursing: unavailable,
    appointments: unavailable,
    "ai-explanations": unavailable,
    "marketplace-actions": unavailable,
  };
  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    ...scoped,
    asOf: s.now,
    generatedAt: s.now,
    header: { displayName: s.person.name, fields: [] },
    capabilities,
    observations: [],
    findings: [],
    studies: [],
    timeline,
    links: [],
  };
}
