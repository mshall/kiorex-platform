/**
 * eRx relay retention, pure rules (no I/O).
 *  - The 10 year floor (founder default of 29 Nov 2026) is a MINIMUM: a configured value below 10 years is raised to 10, never honoured.
 *  - Default is KEEP: a delivered row (ids and closed codes only) is never hard deleted unless RX_RELAY_HARD_DELETE=true, and then only after the floor.
 *  - The encrypted payload of a delivered, patient-chosen hand-off (kept only so the patient can still change pharmacy) is dropped after RX_RELAY_CHOICE_KEEP_DAYS (default 14, minimum 1).
 */
export const RETENTION_FLOOR_YEARS = 10;
export const DEFAULT_CHOICE_KEEP_DAYS = 14;

export interface RetentionPolicy { choiceKeepDays: number; years: number; hardDelete: boolean; yearsRaisedToFloor: boolean }

const num = (v: string | undefined) => { const n = Number(v); return v !== undefined && v.trim() !== '' && Number.isFinite(n) ? n : null; };

export function retentionPolicy(env: Record<string, string | undefined> = process.env): RetentionPolicy {
  const keep = num(env.RX_RELAY_CHOICE_KEEP_DAYS);
  const years = num(env.RX_RELAY_RETENTION_YEARS);
  const effectiveYears = Math.max(RETENTION_FLOOR_YEARS, years === null ? RETENTION_FLOOR_YEARS : years);
  return {
    choiceKeepDays: Math.max(1, Math.floor(keep ?? DEFAULT_CHOICE_KEEP_DAYS)),
    years: effectiveYears,
    hardDelete: env.RX_RELAY_HARD_DELETE === 'true', // anything else, including 'TRUE', '1' or unset, keeps
    yearsRaisedToFloor: years !== null && years < RETENTION_FLOOR_YEARS,
  };
}

export function cutoffs(now: Date, p: RetentionPolicy): { payloadBefore: Date; deleteBefore: Date } {
  const payloadBefore = new Date(now.getTime() - p.choiceKeepDays * 86_400_000);
  const deleteBefore = new Date(now); deleteBefore.setUTCFullYear(deleteBefore.getUTCFullYear() - p.years);
  return { payloadBefore, deleteBefore };
}
