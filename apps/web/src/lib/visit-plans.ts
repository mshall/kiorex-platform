/** Visit plans on the patient side: the choices and the rules the time picker enforces (the clinic checks the same rules again). Pure. */
export type PlanChoice = "ONE_TIME" | "W1" | "W2" | "W3" | "MONTHLY" | "SESSIONS" | "PROPOSE";
export const PLAN_CHOICES: PlanChoice[] = ["ONE_TIME", "W1", "W2", "W3", "MONTHLY", "SESSIONS", "PROPOSE"];
export type VisitPlan = { kind: "ONE_TIME" | "WEEKS" | "MONTHLY" | "SESSIONS"; startDate: string; weeks?: number; visitsPerWeek?: number; sessions?: number; weekdays?: number[]; timeOfDay?: string };
export type PlanAvailability = { timezone: string; typeId: string; location: string; plan: { kind: string; from: string; to: string; visitsWanted: number; perWeek: number | null; periodDays: number | null }; days: { date: string; slots: { startsAt: string; endsAt: string }[] }[]; suggestion: string[]; shortfall: number };

export const needsPerWeek = (c: PlanChoice) => c === "W1" || c === "W2" || c === "W3" || c === "MONTHLY";

/** null for PROPOSE: the patient asks the provider to propose the schedule (the classic care-plan request). */
export function planOf(c: { choice: PlanChoice; startDate: string; perWeek: number; sessions: number; weekdays: number[]; timeOfDay: string }): VisitPlan | null {
  const pref = { ...(c.weekdays.length ? { weekdays: [...c.weekdays].sort() } : {}), ...(c.timeOfDay ? { timeOfDay: c.timeOfDay } : {}) };
  switch (c.choice) {
    case "PROPOSE": return null;
    case "ONE_TIME": return { kind: "ONE_TIME", startDate: c.startDate, ...pref };
    case "W1": case "W2": case "W3": return { kind: "WEEKS", startDate: c.startDate, weeks: Number(c.choice.slice(1)), visitsPerWeek: c.perWeek, ...pref };
    case "MONTHLY": return { kind: "MONTHLY", startDate: c.startDate, visitsPerWeek: c.perWeek, ...pref };
    case "SESSIONS": return { kind: "SESSIONS", startDate: c.startDate, sessions: c.sessions, visitsPerWeek: c.perWeek, ...pref };
  }
}

const dayNo = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;
/** Index of the plan week (7-day block counted from the plan's first day). */
export const weekOf = (from: string, date: string) => Math.floor((dayNo(date) - dayNo(from)) / 7);

/** Why another time cannot be added on this day (null: it can): one visit per day, the weekly limit, all visits chosen. */
export function blocked(a: PlanAvailability, picked: Map<string, string>, date: string): "DAY" | "WEEK" | "ALL" | null {
  if (picked.has(date)) return "DAY";
  if (picked.size >= a.plan.visitsWanted) return "ALL";
  if (a.plan.perWeek !== null && [...picked.keys()].filter((d) => weekOf(a.plan.from, d) === weekOf(a.plan.from, date)).length >= a.plan.perWeek) return "WEEK";
  return null;
}

/** The suggested times as a selection: clinic-local day -> start time. */
export function selectionOf(a: PlanAvailability, starts: string[]): Map<string, string> {
  const dayOf = new Map(a.days.flatMap((d) => d.slots.map((s) => [s.startsAt, d.date] as const)));
  const m = new Map<string, string>();
  for (const s of starts) { const d = dayOf.get(s); if (d) m.set(d, s); }
  return m;
}

export function weeksOf(a: PlanAvailability) {
  const out: { index: number; days: PlanAvailability["days"] }[] = [];
  for (const d of a.days) { const w = weekOf(a.plan.from, d.date); (out[w] ??= { index: w, days: [] }).days.push(d); }
  return out.filter(Boolean);
}
