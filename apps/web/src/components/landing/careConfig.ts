// The patient-facing service directory of the landing page. A new category is one entry here plus its two words in lp.*.json: no new component.
// `flag` decides availability from the control plane, fail closed: no flag answer means "coming soon", never "available".
import { Activity, FlaskConical, HeartPulse, IdCard, Pill, ScanLine, ShieldCheck, Stethoscope, Video, type LucideIcon } from "lucide-react";
import { SurgicalIcon, ToothIcon } from "@/components/icons/care";

export interface CareEntry { id: string; icon: LucideIcon; to: string; flag?: string }

export const CARE_DIRECTORY: CareEntry[] = [
  { id: "doctors", icon: Stethoscope, to: "/search" },
  { id: "tele", icon: Video, to: "/telemedicine", flag: "kiorex.telemedicine" },
  { id: "labs", icon: FlaskConical, to: "/lab", flag: "kiorex.lab_bookings" },
  { id: "imaging", icon: ScanLine, to: "/imaging", flag: "kiorex.radiology_bookings" },
  { id: "pharmacies", icon: Pill, to: "/pharmacy", flag: "kiorex.pharmacy_orders" },
  { id: "dental", icon: ToothIcon, to: "/dental", flag: "dental.patient_app" },
  { id: "nursing", icon: HeartPulse, to: "/care", flag: "kiorex.home_visits" },
  { id: "physio", icon: Activity, to: "/care", flag: "kiorex.home_visits" },
  { id: "surgical", icon: SurgicalIcon, to: "/surgical-care", flag: "kiorex.surgical_care" },
  { id: "records", icon: ShieldCheck, to: "/records", flag: "kiorex.record_vault" },
  { id: "passport", icon: IdCard, to: "/passport", flag: "kiorex.health_passport" },
];

/** Surgical case journey as the patient sees it. `travel` appears only where medical travel is verified and enabled (it is not today). */
export const SURGICAL_STEPS: { id: string; owner: "you" | "kiorex" | "provider"; travelOnly?: boolean }[] = [
  { id: "discover", owner: "you" },
  { id: "inquiry", owner: "you" },
  { id: "assessment", owner: "provider" },
  { id: "quote", owner: "provider" },
  { id: "consent", owner: "provider" },
  { id: "travel", owner: "kiorex", travelOnly: true },
  { id: "procedure", owner: "provider" },
  { id: "followup", owner: "provider" },
];

export const ECOSYSTEM: { id: string; icon: LucideIcon }[] = [
  { id: "clinics", icon: Stethoscope },
  { id: "dental", icon: ToothIcon },
  { id: "labs", icon: FlaskConical },
  { id: "radiology", icon: ScanLine },
  { id: "pharmacy", icon: Pill },
  { id: "nursing", icon: HeartPulse },
  { id: "surgical", icon: SurgicalIcon },
];
