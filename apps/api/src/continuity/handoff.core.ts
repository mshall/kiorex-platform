/**
 * Depth Master 06.07: referral to follow-up chain and its exception queue. Pure rules.
 * Stages in order: ISSUED, ACCEPTED, SCHEDULED, ATTENDED (collection or attendance), PROCESSED, RELEASED (authorised release), PATIENT_NOTIFIED, DOCTOR_REVIEWED, FOLLOW_UP_DONE.
 * Events arrive late, twice and out of order: the stage is the highest stage seen, a duplicate event id counts once, and an earlier stage that never arrived
 * while a later one did is itself an exception (MISSING_EVENT). A sent message proves nothing about review: only a DOCTOR_REVIEWED event from the responsible team does,
 * and it covers only the version it names (an amended result needs a new review).
 */
export const STAGES = ['ISSUED', 'ACCEPTED', 'SCHEDULED', 'ATTENDED', 'PROCESSED', 'RELEASED', 'PATIENT_NOTIFIED', 'DOCTOR_REVIEWED', 'FOLLOW_UP_DONE'] as const;
export type Stage = (typeof STAGES)[number];
export const stageIndex = (s: Stage): number => STAGES.indexOf(s);

export interface HandoffEvent {
  eventId: string;
  stage: Stage;
  at: Date;
  /** Result or report version this event is about (RELEASED, PATIENT_NOTIFIED, DOCTOR_REVIEWED). */
  version?: number;
  /** A PATIENT_NOTIFIED or any stage event whose delivery to the partner failed; recoverable, never silently dropped. */
  failed?: boolean;
  /** The partner declared itself unavailable for this handoff. */
  partnerUnavailable?: boolean;
}

export type ExceptionKind = 'MISSING_EVENT' | 'OVERDUE_HANDOFF' | 'PARTNER_UNAVAILABLE' | 'NOTIFICATION_FAILED' | 'UNREVIEWED_RESULT' | 'AMENDED_RESULT_UNACKNOWLEDGED';
export type OwnerRole = 'ops_admin' | 'ordering_team' | 'performing_team';

export interface HandoffConfig {
  /** Hours a handoff may wait for the NEXT stage after the previous one. A stage without an entry never goes overdue by itself. */
  maxHoursToNext: Partial<Record<Stage, number>>;
  /** Hours after RELEASED within which the responsible team must record DOCTOR_REVIEWED. */
  reviewWithinHours: number;
  /** Grace before a skipped earlier stage is reported (late events are normal). */
  missingGraceHours: number;
  /** Stages this kind of referral must show. A stage a source system cannot observe (so it can never send the event) is left out and is not reported as missing. */
  required: readonly Stage[];
}
export const DEFAULT_HANDOFF_CONFIG: HandoffConfig = {
  // NEEDS_HUMAN: clinical operations confirm these targets per protocol before any provider relies on them; they are configuration, not clinical rules
  maxHoursToNext: { ISSUED: 72, ACCEPTED: 72, SCHEDULED: 168, ATTENDED: 72, PROCESSED: 48, RELEASED: 24, FOLLOW_UP_DONE: undefined },
  reviewWithinHours: 72,
  missingGraceHours: 24,
  required: STAGES,
};

export interface ExceptionDraft { kind: ExceptionKind; key: string; ownerRole: OwnerRole; severity: 'MEDIUM' | 'HIGH'; stage: Stage; version: number | null; dueAt: Date }

const H = 3_600_000;
const plus = (d: Date, h: number) => new Date(d.getTime() + h * H);

export interface HandoffState { stage: Stage; reached: Map<Stage, Date>; latestReleased: number; reviewedVersion: number; notifiedVersion: number }

/** Deduplicates by event id (first occurrence wins) and folds events in any order. */
export function foldEvents(events: readonly HandoffEvent[]): HandoffState {
  const seen = new Set<string>();
  const reached = new Map<Stage, Date>();
  let latestReleased = 0, reviewedVersion = 0, notifiedVersion = 0;
  for (const e of events) {
    if (seen.has(e.eventId)) continue;
    seen.add(e.eventId);
    if (e.failed) continue; // a failed delivery did not happen (it still raises NOTIFICATION_FAILED below)
    const prev = reached.get(e.stage);
    if (!prev || e.at < prev) reached.set(e.stage, e.at);
    const v = e.version ?? 1;
    if (e.stage === 'RELEASED') latestReleased = Math.max(latestReleased, v);
    if (e.stage === 'DOCTOR_REVIEWED') reviewedVersion = Math.max(reviewedVersion, v);
    if (e.stage === 'PATIENT_NOTIFIED') notifiedVersion = Math.max(notifiedVersion, v);
  }
  const stage = [...reached.keys()].sort((a, b) => stageIndex(b) - stageIndex(a))[0] ?? 'ISSUED';
  return { stage, reached, latestReleased, reviewedVersion, notifiedVersion };
}

export function evaluateHandoff(ref: string, events: readonly HandoffEvent[], now: Date, cfg: HandoffConfig = DEFAULT_HANDOFF_CONFIG): { state: HandoffState; exceptions: ExceptionDraft[]; done: boolean } {
  const state = foldEvents(events);
  const out: ExceptionDraft[] = [];
  const top = stageIndex(state.stage);
  const done = state.reached.has('FOLLOW_UP_DONE');

  // a later stage without an earlier one (the event was lost or never sent): ask whoever owns the earlier step
  for (let i = 0; i < top; i++) {
    const s = STAGES[i]!;
    if (state.reached.has(s) || !cfg.required.includes(s)) continue;
    const later = state.reached.get(state.stage)!;
    // ISSUED is implied by the handoff existing; only report the others once the grace passed
    if (s === 'ISSUED') continue;
    if (now.getTime() - later.getTime() >= cfg.missingGraceHours * H) out.push({ kind: 'MISSING_EVENT', key: `${ref}:MISSING:${s}`, ownerRole: 'ops_admin', severity: 'MEDIUM', stage: s, version: null, dueAt: plus(later, cfg.missingGraceHours) });
  }

  // waiting too long for the next stage
  if (!done) {
    const waitingSince = state.reached.get(state.stage)!;
    const limit = cfg.maxHoursToNext[state.stage];
    // after RELEASED the waiting is about notification and review, handled below with their own owners
    if (limit !== undefined && state.stage !== 'RELEASED' && state.stage !== 'PATIENT_NOTIFIED' && state.stage !== 'DOCTOR_REVIEWED' && now.getTime() - waitingSince.getTime() >= limit * H)
      out.push({ kind: 'OVERDUE_HANDOFF', key: `${ref}:OVERDUE:${state.stage}`, ownerRole: stageIndex(state.stage) >= stageIndex('SCHEDULED') ? 'performing_team' : 'ordering_team', severity: 'MEDIUM', stage: state.stage, version: null, dueAt: plus(waitingSince, limit) });
  }

  for (const e of events) {
    if (e.partnerUnavailable) out.push({ kind: 'PARTNER_UNAVAILABLE', key: `${ref}:PARTNER:${e.stage}`, ownerRole: 'ops_admin', severity: 'MEDIUM', stage: e.stage, version: null, dueAt: e.at });
  }
  const failedNotify = events.filter((e) => e.stage === 'PATIENT_NOTIFIED' && e.failed);
  if (state.latestReleased > 0 && state.notifiedVersion < state.latestReleased && failedNotify.length)
    out.push({ kind: 'NOTIFICATION_FAILED', key: `${ref}:NOTIFY:${state.latestReleased}`, ownerRole: 'ops_admin', severity: 'MEDIUM', stage: 'PATIENT_NOTIFIED', version: state.latestReleased, dueAt: failedNotify[failedNotify.length - 1]!.at });

  // review: only an explicit review of the latest released version closes it, whatever messages were sent
  if (state.latestReleased > 0 && state.reviewedVersion < state.latestReleased) {
    const rel = [...events].filter((e) => e.stage === 'RELEASED' && (e.version ?? 1) === state.latestReleased).sort((a, b) => a.at.getTime() - b.at.getTime())[0]!;
    const due = plus(rel.at, cfg.reviewWithinHours);
    if (now >= due) {
      const amended = state.reviewedVersion > 0; // an earlier version was reviewed: this is a correction nobody acknowledged
      out.push({ kind: amended ? 'AMENDED_RESULT_UNACKNOWLEDGED' : 'UNREVIEWED_RESULT', key: `${ref}:${amended ? 'AMENDED' : 'UNREVIEWED'}:${state.latestReleased}`, ownerRole: 'ordering_team', severity: 'HIGH', stage: 'RELEASED', version: state.latestReleased, dueAt: due });
    }
  }
  return { state, exceptions: out, done };
}

/** Completion per required step over many handoffs: counts reaching each stage, for the "completion per step" measure (no incentive to add visits). */
export function completionByStep(states: readonly HandoffState[]): Record<Stage, { reached: number; of: number }> {
  const out = {} as Record<Stage, { reached: number; of: number }>;
  for (const s of STAGES) out[s] = { reached: states.filter((x) => x.reached.has(s)).length, of: states.length };
  return out;
}
