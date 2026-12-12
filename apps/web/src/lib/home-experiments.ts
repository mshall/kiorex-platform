/**
 * Homepage experiments A, B and C (Depth Master section 05 and 15). One surface, `landing.home.hero_layout`, on the server allowlist
 * (apps/api/src/growth/experiments/surfaces.ts). The server decides the variant: no consent, no running experiment, a stopped experiment
 * or a failed call is variant A, which is also what every visitor sees today. Nothing here is a result: these are definitions to review before
 * anyone creates and starts the experiment (a second person approves and starts it; stopping reverts everyone to A at once).
 *
 * Invariants checked by tests: the care search stays in the first column in every variant (above the fold on a 320 px phone), B is labelled as an
 * example and never shown as live data, C only ever shows real bookable slots and falls back to A when there are none.
 */
import type { ExperimentAssignment } from "./experiments";

export const HOME_EXPERIMENT_SURFACE = "landing.home.hero_layout";
export type HomeVariant = "A" | "B" | "C";
/** Server variant keys: control is A. */
export const VARIANT_KEY: Record<HomeVariant, string> = { A: "control", B: "b", C: "c" };

export interface HomeExperimentSpec {
  variant: HomeVariant;
  label: string;
  hypothesis: string;
  eligible: string;
  /** a key of the server metric registry (apps/api/src/growth/experiments/experiment.types.ts METRICS) */
  primaryMetric: "booking_started";
  /** read-outs, not decision metrics */
  secondary: string[];
  /** every one is a server metric key with a non-inferiority margin in rate points */
  guardrails: { metric: "page_slow" | "page_error" | "cancellation"; marginAbs: number }[];
  sample: string;
  stoppingRule: string;
  rollback: string;
  searchAboveFold: true;
  fixtureLabelled: boolean;
}

const COMMON_STOP = "Fixed horizon, two full weekly cycles at least, no peeking at the primary metric. Stop early only on a guardrail breach or sample ratio mismatch (the evaluator job does both). Do not declare a winner below the planned sample, and report the interval, not just the point estimate.";
const COMMON_ROLLBACK = "Stop the experiment in the growth admin: assignment checks the status on every call, so every visitor returns to A immediately. Remove the variant component in a follow-up change; there is no data migration.";
const COMMON_SAMPLE = "Sample size from the baseline booking_started rate per eligible visitor measured in the pilot, a minimum detectable effect agreed before the start, alpha 0.05, power 0.8. Until a baseline exists the experiment must not start (no invented numbers).";

export const HOME_EXPERIMENTS: Record<HomeVariant, HomeExperimentSpec> = {
  A: {
    variant: "A", label: "Particle illustration (current, control)",
    hypothesis: "Control. The existing connected-care illustration beside the search.",
    eligible: "Consented visitors on the signed-out home page, web, Arabic or English, live market.",
    primaryMetric: "booking_started", secondary: ["booking_confirmed per eligible visitor", "search_started rate"],
    guardrails: [{ metric: "page_slow", marginAbs: 0.02 }, { metric: "page_error", marginAbs: 0.005 }],
    sample: COMMON_SAMPLE, stoppingRule: COMMON_STOP, rollback: COMMON_ROLLBACK, searchAboveFold: true, fixtureLabelled: false,
  },
  B: {
    variant: "B", label: "Journey: booking, prescription, result, follow-up",
    hypothesis: "Showing the continuity after the visit (labelled example) beside the search raises the share of visitors who start a booking, because the reason to come back is visible before the first search.",
    eligible: "Same as A. Not shown in prelaunch or when the care journey claims are not operational in the market.",
    primaryMetric: "booking_started", secondary: ["booking_confirmed per eligible visitor", "return visit within 90 days (cohort, mature only)"],
    guardrails: [{ metric: "page_slow", marginAbs: 0.02 }, { metric: "page_error", marginAbs: 0.005 }, { metric: "cancellation", marginAbs: 0.01 }],
    sample: COMMON_SAMPLE, stoppingRule: COMMON_STOP, rollback: COMMON_ROLLBACK, searchAboveFold: true, fixtureLabelled: true,
  },
  C: {
    variant: "C", label: "Nearby appointments",
    hypothesis: "Showing the next real bookable slots of verified providers raises booking starts because the visitor sees supply before searching.",
    eligible: "Same as A, and only when the market is live and the slot query returns at least one bookable slot. Otherwise the visitor sees A and is not counted as exposed.",
    primaryMetric: "booking_started", secondary: ["booking_confirmed per eligible visitor", "slot accuracy at start of booking"],
    guardrails: [{ metric: "page_slow", marginAbs: 0.02 }, { metric: "page_error", marginAbs: 0.005 }, { metric: "cancellation", marginAbs: 0.01 }],
    sample: COMMON_SAMPLE, stoppingRule: COMMON_STOP, rollback: COMMON_ROLLBACK, searchAboveFold: true, fixtureLabelled: false,
  },
};

/** Prelaunch note: the server metric registry has no prelaunch opt-in metric yet, so no experiment may run in a market that is not live (dependency, see the matrix row 05.22). */
export const PRELAUNCH_METRIC_GAP = "waitlist_optin is not in the server metric registry; add it before any prelaunch experiment.";

export function homeVariantOf(list: readonly ExperimentAssignment[]): HomeVariant {
  const v = list.find((a) => a.surface === HOME_EXPERIMENT_SURFACE)?.variant;
  return v === VARIANT_KEY.B ? "B" : v === VARIANT_KEY.C ? "C" : "A";
}
export const homeExperimentKey = (list: readonly ExperimentAssignment[]): string | null => list.find((a) => a.surface === HOME_EXPERIMENT_SURFACE)?.experiment ?? null;

/** Definition problems (empty = complete). Used by the unit test and by whoever creates the experiment. */
export function specProblems(s: HomeExperimentSpec): string[] {
  const p: string[] = [];
  for (const k of ["hypothesis", "eligible", "sample", "stoppingRule", "rollback"] as const) if (s[k].trim().length < 20) p.push(`${k} is missing`);
  if (!s.guardrails.length) p.push("no guardrail");
  if (s.guardrails.some((g) => !(g.marginAbs > 0 && g.marginAbs <= 0.05))) p.push("guardrail margin out of range");
  if (!s.guardrails.some((g) => g.metric === "page_slow")) p.push("speed guardrail missing");
  if (s.searchAboveFold !== true) p.push("search must stay above the fold");
  return p;
}
