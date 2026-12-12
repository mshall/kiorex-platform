/**
 * Depth Master 06.08: configurable follow-up, provider-approved repeat care, vaccination reminders and missed-visit recovery. Pure decisions.
 * It decides WHETHER a reminder may be queued; the single platform messaging path (EngagementService.notify, which applies consent, quiet hours, dedupe and
 * the channel gates) delivers it. Nothing here sends. Rules: opt-out beats everything, repeat care and vaccination need a provider instruction (no autonomous
 * recall), the attempt count is capped, attempts are spaced, a resolved step (booked, attended, declined or done elsewhere) is never nagged, and the wording
 * is generic (no condition, test, medicine or facility name in a message that can show on a lock screen).
 */
export const RECALL_KINDS = ['FOLLOW_UP', 'REPEAT_CARE', 'VACCINATION', 'MISSED_VISIT'] as const;
export type RecallKind = (typeof RECALL_KINDS)[number];

export interface RecallPolicy {
  /** Hours between attempts. */
  spacingHours: number;
  maxAttempts: number;
  /** MISSED_VISIT: wait this long after the missed time before the first recovery message. */
  missedVisitDelayHours: number;
  /** Kinds that exist only on a provider's instruction. */
  providerApprovalRequired: readonly RecallKind[];
}
export const DEFAULT_RECALL_POLICY: RecallPolicy = { spacingHours: 72, maxAttempts: 3, missedVisitDelayHours: 24, providerApprovalRequired: ['REPEAT_CARE', 'VACCINATION'] };

export type StepState = 'OPEN' | 'BOOKED' | 'ATTENDED' | 'DECLINED' | 'DONE_ELSEWHERE' | 'CANCELLED';
export interface RecallCandidate {
  ref: string;
  sub: string;
  kind: RecallKind;
  dueAt: Date;
  /** A provider (clinician) instruction exists for it. */
  providerApproved: boolean;
  stepState: StepState;
  attempts: number;
  lastAttemptAt: Date | null;
}
export interface RecallPrefs { optedOutAll: boolean; optedOutKinds: readonly RecallKind[] }

export type RecallSkip = 'OPTED_OUT' | 'NOT_PROVIDER_APPROVED' | 'RESOLVED' | 'NOT_DUE' | 'ATTEMPTS_EXHAUSTED' | 'TOO_SOON';
export type RecallDecision = { send: true; kind: RecallKind; dedupeKey: string; attempt: number; template: 'FOLLOW_UP_DUE' | 'RECALL_REPEAT_CARE' | 'RECALL_VACCINATION' | 'RECALL_MISSED_VISIT' } | { send: false; reason: RecallSkip };

const H = 3_600_000;
export const TEMPLATE_FOR: Record<RecallKind, 'FOLLOW_UP_DUE' | 'RECALL_REPEAT_CARE' | 'RECALL_VACCINATION' | 'RECALL_MISSED_VISIT'> = {
  FOLLOW_UP: 'FOLLOW_UP_DUE', REPEAT_CARE: 'RECALL_REPEAT_CARE', VACCINATION: 'RECALL_VACCINATION', MISSED_VISIT: 'RECALL_MISSED_VISIT',
};

export function decideRecall(c: RecallCandidate, prefs: RecallPrefs, now: Date, policy: RecallPolicy = DEFAULT_RECALL_POLICY): RecallDecision {
  if (prefs.optedOutAll || prefs.optedOutKinds.includes(c.kind)) return { send: false, reason: 'OPTED_OUT' };
  if (c.stepState !== 'OPEN') return { send: false, reason: 'RESOLVED' };
  if (policy.providerApprovalRequired.includes(c.kind) && !c.providerApproved) return { send: false, reason: 'NOT_PROVIDER_APPROVED' };
  const first = c.kind === 'MISSED_VISIT' ? c.dueAt.getTime() + policy.missedVisitDelayHours * H : c.dueAt.getTime();
  if (now.getTime() < first) return { send: false, reason: 'NOT_DUE' };
  if (c.attempts >= policy.maxAttempts) return { send: false, reason: 'ATTEMPTS_EXHAUSTED' };
  if (c.lastAttemptAt && now.getTime() - c.lastAttemptAt.getTime() < policy.spacingHours * H) return { send: false, reason: 'TOO_SOON' };
  const attempt = c.attempts + 1;
  // one key per (step, attempt): a re-run of the same job queues nothing new, and a retry of attempt N is the same message
  return { send: true, kind: c.kind, attempt, dedupeKey: `recall:${c.kind}:${c.ref}:${attempt}`, template: TEMPLATE_FOR[c.kind] };
}
