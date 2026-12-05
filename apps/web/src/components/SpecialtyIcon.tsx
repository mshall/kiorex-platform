import type { ReactNode } from "react";
import { normalizeSpecialty } from "@/lib/specialties";
import { cn } from "@/lib/utils";

/** Per-specialty icon set (Q11 P3 + CDO 5 Dec 2026). One 24 px grid, 1.75 stroke, round caps/joins, brand ramps: the body strokes in the current colour (indigo),
 *  a secondary detail in Ocean and one small Coral accent (never the only carrier of meaning). Drawn in-house, no stock art. */
const O = "stroke-ocean", C = "stroke-pulse";
const ICONS: Record<string, ReactNode> = {
  general_medicine: <><path d="M6 3v5.5a4 4 0 008 0V3" /><path d="M10 12.5V15a4.5 4.5 0 009 0v-1.5" className={O} /><circle cx="19" cy="11.5" r="2" className={C} /></>,
  pediatrics: <><circle cx="12" cy="13" r="7.5" /><path d="M9.5 13v.2M14.5 13v.2" className={O} /><path d="M9.8 16.2c1.3 1.1 3.1 1.1 4.4 0" className={O} /><path d="M12 5.5C12 3.8 13 3 14.5 3" className={C} /></>,
  dermatology: <><path d="M3.5 8c2.2-1.6 3.8 1.6 6 0s3.8 1.6 6 0 3.8 1.6 5 .6" /><path d="M3.5 13c2.2-1.6 3.8 1.6 6 0s3.8 1.6 6 0 3.8 1.6 5 .6" className={O} /><path d="M12 21c-1.6 0-2.5-1.1-2.5-2.3 0-1.4 2.5-3.7 2.5-3.7s2.5 2.3 2.5 3.7c0 1.2-.9 2.3-2.5 2.3z" className={C} /></>,
  dentistry: <><path d="M7.5 3.5C5 3.5 3.8 5.7 4.3 8.5c.4 2.2 1.2 3.5 1.5 6 .3 2.4.8 6 2.2 6 1.2 0 1.3-3.4 2-5 .4-.9 1.2-.9 1.6 0 .7 1.6.8 5 2 5 1.4 0 1.9-3.6 2.2-6 .3-2.5 1.1-3.8 1.5-6 .5-2.8-.7-5-3.2-5-1.8 0-2.3.8-4.1.8S9.300 3.500 7.500 3.500z" /><path d="M8.500 7.500c.8.5 1.700.7 2.500.7" className={C} /></>,
  cardiology: <><path d="M12 20.5S4.500 16 4.500 10A4.200 4.200 0 0112 7.800 4.200 4.200 0 0119.500 10c0 6-7.500 10.500-7.500 10.500z" /><path d="M6.500 12.500h3l1.500-3 2.200 5 1.500-2h2.800" className={C} /></>,
  obstetrics_gynecology: <><circle cx="12" cy="9" r="5" /><path d="M12 14v7M9 18h6" className={O} /><circle cx="12" cy="9" r=".6" className={C} /></>,
  ent: <><path d="M7.500 10.500a4.500 4.500 0 119 0c0 2.800-2.200 3.300-2.200 5.700a2.800 2.800 0 01-5.600 0" /><path d="M10.800 10.500a1.200 1.200 0 112.400 0c0 1-1.200 1.300-1.200 2.300" className={O} /><path d="M19.500 6.500c.8.800 1.200 1.800 1.200 3" className={C} /></>,
  ophthalmology: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="3.200" className={O} /><circle cx="13" cy="11" r=".7" className={C} /></>,
  orthopedics: <><path d="M5.500 14.500a2.500 2.500 0 103.500 3.500l9-9a2.500 2.500 0 10-3.500-3.500z" /><path d="M10 14l-1.500 1.500" className={C} /></>,
  psychiatry: <><path d="M8 20v-4.200A6.500 6.500 0 1118 10.200c0 1.200-.5 1.800-1 2.800V16a1 1 0 01-1 1h-2.500V20" /><path d="M11 9.500a2 2 0 013.200 1.600c0 1.500-2.200 1.500-2.200 3.200" className={O} /><circle cx="12" cy="16" r=".5" className={C} /></>,
  physio_therapy: <><circle cx="14.500" cy="4.500" r="2" /><path d="M12 9l-3 4.500 3.500 2V21" /><path d="M12 9l4.500 2 1.500 4.500" className={O} /><path d="M5 20.500l3-5" className={C} /></>,
  internal_medicine: <><rect x="5.500" y="4" width="13" height="17" rx="2.500" /><path d="M9.500 3h5v3h-5z" className={O} /><path d="M12 10.500v6M9 13.500h6" className={C} /></>,
  family_medicine: <><circle cx="8.500" cy="8" r="2.500" /><circle cx="16.500" cy="9.500" r="2" className={O} /><path d="M3.500 19c0-3 2-5 5-5s5 2 5 5M14 19c0-2.200 1.200-3.800 3-3.800s3 1.400 3 3.800" /><path d="M12 5.500c0-1 .8-1.500 1.500-1.500" className={C} /></>,
  urology: <><path d="M9 3.500C5.800 3.500 4 6.500 4 10c0 4 2.200 10.500 5.200 10.500 2.200 0 2-2.300 2.300-3.700.3-1.200 1.200-1.800 3-1.800 2.300 0 3.500-1.200 3.500-3.200 0-3.600-3.500-8.300-9-8.300z" /><path d="M12.500 8.500c-.8 1-.8 2 0 3" className={C} /></>,
  nursing: <><path d="M3.500 11.500L12 4l8.500 7.500" /><path d="M5.500 10v10h13V10" /><path d="M12 12.800v4.500M9.800 15h4.400" className={C} /></>,
  laboratory: <><path d="M9 3h6M10 3v6.200l-4.800 8.300A2 2 0 007 20.500h10a2 2 0 001.800-3L14 9.200V3" /><path d="M7.600 15h8.800" className={O} /><circle cx="12" cy="17.500" r=".6" className={C} /></>,
  radiology: <><rect x="4" y="3.500" width="16" height="17" rx="2.500" /><path d="M12 7v10" className={O} /><path d="M8.300 9.500c2.300.6 5.100.6 7.400 0M8.300 13c2.300.6 5.100.6 7.400 0" className={O} /><circle cx="12" cy="6" r=".5" className={C} /></>,
  aesthetics: <><path d="M10.500 4l1.800 5.200 5.200 1.800-5.200 1.800-1.800 5.200-1.800-5.200L3.500 11l5.200-1.800z" /><path d="M18 15.500l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7z" className={C} /></>,
  pain_management: <><circle cx="12" cy="12" r="8.500" /><path d="M13 6.500L9 12.500h3.500L11 17.500l4.500-6.500H12z" className={C} /></>,
  polyclinic: <><rect x="4" y="5" width="10" height="15" rx="1.500" /><path d="M14 11h4.500a1.500 1.500 0 011.500 1.500V20" className={O} /><path d="M9 9v5M6.500 11.500h5" className={C} /></>,
  // catalogue expansion (live GET /specialties) — distinct marks so chips are not a wall of "other" dots
  allergy_immunology: <><path d="M12 3.5c-2.2 3.2-5.5 5.2-5.5 9.2A5.5 5.5 0 0012 20.5a5.5 5.5 0 005.5-7.8C17.5 8.7 14.2 6.7 12 3.5z" /><path d="M10 12.5h4M12 10.5v4" className={C} /></>,
  anesthesiology: <><circle cx="12" cy="8" r="3.5" /><path d="M7 20c.8-3.2 2.8-5 5-5s4.2 1.8 5 5" className={O} /><path d="M9.5 8h5" className={C} /></>,
  audiology: <><path d="M4.5 12a7.5 7.5 0 0115 0" /><path d="M7.5 12a4.5 4.5 0 019 0" className={O} /><circle cx="12" cy="12" r="1.5" className={C} /></>,
  cardiothoracic_surgery: <><path d="M12 20.5S5 16 5 10.5A3.8 3.8 0 0112 8a3.8 3.8 0 017 2.5c0 5.5-7 10-7 10z" /><path d="M8 12h3l1.2-2.5L14 15l1.2-2H18" className={C} /><path d="M4 6.5h4M16 6.5h4" className={O} /></>,
  diabetes_endocrinology: <><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3.5 2" className={O} /><circle cx="12" cy="12" r="1" className={C} /></>,
  emergency_medicine: <><path d="M13 3L6.5 13.5h4.2L10 21l7.2-11.2h-4.5z" className={C} /></>,
  gastroenterology: <><path d="M8 4.5c0 2 1.5 3 1.5 5S8 12.5 8 15a4 4 0 008 0c0-2.5-1.5-3.5-1.5-5.5S16 6.5 16 4.5" /><path d="M10 8.5c1 .6 3 .6 4 0" className={C} /></>,
  general_surgery: <><path d="M8 4l-2 4 6 12 6-12-2-4" /><path d="M7 8h10" className={O} /><path d="M12 8v12" className={C} /></>,
  geriatrics: <><circle cx="12" cy="7.5" r="3" /><path d="M5.5 20c1-4 3.2-6 6.5-6s5.5 2 6.5 6" className={O} /><path d="M15 5.5c.8-.8 2-.6 2.4.4" className={C} /></>,
  haematology: <><path d="M12 3.5c-3.2 4.2-6.5 7-6.5 11A6.5 6.5 0 0012 21a6.5 6.5 0 006.5-6.5c0-4-3.3-6.8-6.5-11z" /><path d="M10 13.5h4" className={C} /></>,
  infectious_diseases: <><circle cx="12" cy="12" r="3" /><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.2 2.2M15.8 15.8L18 18M18 6l-2.2 2.2M8.2 15.8L6 18" className={O} /><circle cx="12" cy="12" r=".7" className={C} /></>,
  nephrology: <><path d="M8 4.5c-2.5 1.5-3.5 4-3.5 7S7 18.5 10 20c0-2 .5-4 2-5.5C13.5 16 14 18 14 20c3-1.5 5.5-5 5.5-8.5s-1-5.5-3.5-7c-1.2 2-2.5 3-3.5 3s-2.3-1-4-3z" /><path d="M12 9.5v3" className={C} /></>,
  neurology: <><path d="M9 4.5c-3 1.5-4 4.5-3 7.5 1.2 3.5 4 5 6 7.5 2-2.5 4.8-4 6-7.5 1-3-.1-6-3-7.5-1.2 2-2.8 3-3 3s-1.8-1-3-3z" /><path d="M10.5 11.5c.8 1.5 2.2 1.5 3 0" className={C} /></>,
  neurosurgery: <><path d="M9 4.5c-3 1.5-4 4.5-3 7.5 1.2 3.5 4 5 6 7.5 2-2.5 4.8-4 6-7.5 1-3-.1-6-3-7.5-1.2 2-2.8 3-3 3s-1.8-1-3-3z" /><path d="M8 8.5h8M12 6.5v4" className={C} /></>,
  nutrition: <><path d="M12 21c-4 0-7-3.2-7-8 0-5 3-9.5 7-9.5s7 4.5 7 9.5c0 4.8-3 8-7 8z" /><path d="M12 6v3" className={O} /><path d="M9.5 12.5c1 .8 4 .8 5 0" className={C} /></>,
  oncology: <><circle cx="12" cy="12" r="3" /><circle cx="7" cy="8" r="2" className={O} /><circle cx="17" cy="8.5" r="1.8" className={O} /><circle cx="8" cy="16.5" r="1.6" className={C} /><circle cx="16.5" cy="15.5" r="2" /></>,
  plastic_surgery: <><path d="M8 5.5c2-2 6-2 8 0 1.5 1.5 2 3.5 1.2 5.5-.6 1.5-2 2.5-3.2 3.5L12 20l-2-5.5c-1.2-1-2.6-2-3.2-3.5C6 9 6.5 7 8 5.5z" /><path d="M10.5 10.5c.8.6 2.2.6 3 0" className={C} /></>,
  pulmonology: <><path d="M8 4.5c-2.5 1-3.5 3.5-3 6.5.4 2.5 2 4 3.5 5.5V20h2.5v-4.5C12.5 14 14 12 14.5 9.5c.5-3-.5-5.5-3-6.5" /><path d="M16 4.5c2.5 1 3.5 3.5 3 6.5-.4 2.5-2 4-3.5 5.5V20H13" className={O} /><path d="M10.5 10h3" className={C} /></>,
  rheumatology: <><path d="M7 20V9.5a2.5 2.5 0 015 0V16" /><path d="M12 16V9a2.5 2.5 0 015 0V20" className={O} /><circle cx="9.5" cy="7" r="1.2" className={C} /></>,
  sports_medicine: <><circle cx="12" cy="5" r="2" /><path d="M8 21l2.5-7L8 11l4-3 4 3-2.5 3L16 21" /><path d="M5 14h3.5M15.5 14H19" className={C} /></>,
  vascular_surgery: <><path d="M5 7c3 0 4 3 7 3s4-3 7-3" /><path d="M5 12c3 0 4 3 7 3s4-3 7-3" className={O} /><path d="M5 17c3 0 4 3 7 3s4-3 7-3" className={C} /></>,
  other: <><circle cx="12" cy="12" r="8.500" /><path d="M8.500 12h.01M12 12h.01M15.500 12h.01" className={O} strokeWidth="2.500" /></>,
};

export function SpecialtyIcon({ code, className }: { code?: string | null; className?: string }) {
  const k = code ? normalizeSpecialty(code) : "other";
  const node = ICONS[k === "home_nursing" ? "nursing" : k] ?? ICONS.other;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={cn("h-5 w-5 shrink-0", className)} aria-hidden="true" focusable="false" data-specialty-icon={k}>{node}</svg>
  );
}

/** Soft tile around the icon (indigo on the accent tint). */
export function SpecialtyTile({ code, className, size = "md" }: { code?: string | null; className?: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-xl bg-accent text-primary", size === "sm" ? "h-8 w-8 [&_svg]:h-4 [&_svg]:w-4" : size === "lg" ? "h-14 w-14 [&_svg]:h-7 [&_svg]:w-7" : "h-11 w-11 [&_svg]:h-6 [&_svg]:w-6", className)}>
      <SpecialtyIcon code={code} />
    </span>
  );
}
