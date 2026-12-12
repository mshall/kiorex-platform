/**
 * Availability policy versions (Depth Master 04): draft, approval (a second person), effective dates, append-only history, rollback and emergency pause.
 * Pure state rules; the service persists the rows. History is never edited: a rollback or a pause is a NEW version that restores or sets a state.
 */
import { AVAILABILITY_MODES, type AvailabilityMode } from './availability.decision';

export type PolicyStatus = 'DRAFT' | 'APPROVED' | 'REJECTED';
export interface PolicyVersion {
  id: string; scopeId: string; version: number; mode: AvailabilityMode; paused: boolean; status: PolicyStatus;
  effectiveFrom: Date | null; note: string; rollbackOf: string | null; emergency: boolean;
  createdBy: string; approvedBy: string | null; createdAt: Date;
}
export class PolicyError extends Error { constructor(public readonly code: string, message: string) { super(message); } }

/** The version in force at `now`: the highest-numbered APPROVED version whose effective date has passed. Drafts and rejected versions never apply. */
export function inForce(history: readonly PolicyVersion[], now: Date): PolicyVersion | null {
  return history.filter((v) => v.status === 'APPROVED' && (!v.effectiveFrom || v.effectiveFrom <= now)).sort((a, b) => b.version - a.version)[0] ?? null;
}
/** The next scheduled change (approved, effective in the future), for the readiness view and preview. */
export function upcoming(history: readonly PolicyVersion[], now: Date): PolicyVersion | null {
  return history.filter((v) => v.status === 'APPROVED' && v.effectiveFrom && v.effectiveFrom > now).sort((a, b) => a.effectiveFrom!.getTime() - b.effectiveFrom!.getTime())[0] ?? null;
}

const RANK: Record<AvailabilityMode, number> = { INTERNAL_TEST: 0, PUBLIC_PRELAUNCH: 1, INVESTOR_DEMO: 1, LIVE: 3 };
/** Does moving from `from` to `to` open MORE of the marketplace? Widening always needs a second approver; narrowing may take effect at once. */
export function widens(from: { mode: AvailabilityMode; paused: boolean } | null, to: { mode: AvailabilityMode; paused: boolean }): boolean {
  const base = from ?? { mode: 'PUBLIC_PRELAUNCH' as AvailabilityMode, paused: false };
  if (base.paused && !to.paused) return true;
  return RANK[to.mode] > RANK[base.mode] && !to.paused;
}

export function validateDraft(d: { mode: string; effectiveFrom?: Date | null; note: string }, now: Date): void {
  if (!(AVAILABILITY_MODES as readonly string[]).includes(d.mode)) throw new PolicyError('INVALID_MODE', `mode must be one of ${AVAILABILITY_MODES.join(', ')}`);
  if (!d.note || d.note.trim().length < 5) throw new PolicyError('NOTE_REQUIRED', 'A reason of at least 5 characters is required');
  if (d.effectiveFrom && Number.isNaN(d.effectiveFrom.getTime())) throw new PolicyError('INVALID_DATE', 'effectiveFrom is not a date');
  if (d.effectiveFrom && d.effectiveFrom.getTime() < now.getTime() - 60_000) throw new PolicyError('EFFECTIVE_IN_PAST', 'effectiveFrom cannot be in the past; omit it to apply on approval');
}

/** A second person approves: the author can never approve their own draft. */
export function assertCanApprove(v: PolicyVersion, actor: string): void {
  if (v.status !== 'DRAFT') throw new PolicyError('NOT_A_DRAFT', `Version ${v.version} is ${v.status}`);
  if (v.createdBy === actor) throw new PolicyError('SECOND_APPROVER_REQUIRED', 'A different administrator must approve this change');
}

export interface NewVersion { mode: AvailabilityMode; paused: boolean; status: PolicyStatus; effectiveFrom: Date | null; note: string; rollbackOf: string | null; emergency: boolean; approvedBy: string | null }

/** Emergency pause: immediate, single administrator, always narrowing. Reviewed afterwards through the audit trail. */
export function buildPause(current: PolicyVersion | null, actor: string, note: string, fallbackMode: AvailabilityMode = 'PUBLIC_PRELAUNCH'): NewVersion {
  if (!note || note.trim().length < 5) throw new PolicyError('NOTE_REQUIRED', 'A reason of at least 5 characters is required');
  return { mode: current?.mode ?? fallbackMode, paused: true, status: 'APPROVED', effectiveFrom: null, note, rollbackOf: null, emergency: true, approvedBy: actor };
}
/** Resume is widening: a draft that a second person approves (unless the pause was never in force). */
export function buildResume(current: PolicyVersion | null, note: string): NewVersion {
  if (!current?.paused) throw new PolicyError('NOT_PAUSED', 'Availability is not paused');
  return { mode: current.mode, paused: false, status: 'DRAFT', effectiveFrom: null, note, rollbackOf: null, emergency: false, approvedBy: null };
}
/** Rollback restores a previous approved version as a NEW version. Narrowing applies at once; widening waits for a second approver. */
export function buildRollback(history: readonly PolicyVersion[], current: PolicyVersion | null, toVersion: number, actor: string, note: string): NewVersion {
  const target = history.find((v) => v.version === toVersion);
  if (!target) throw new PolicyError('VERSION_NOT_FOUND', `No version ${toVersion}`);
  if (target.status !== 'APPROVED') throw new PolicyError('NOT_ROLLBACK_TARGET', 'Only an approved version can be restored');
  if (!note || note.trim().length < 5) throw new PolicyError('NOTE_REQUIRED', 'A reason of at least 5 characters is required');
  const apply = !widens(current, target);
  return { mode: target.mode, paused: target.paused, status: apply ? 'APPROVED' : 'DRAFT', effectiveFrom: null, note, rollbackOf: target.id, emergency: false, approvedBy: apply ? actor : null };
}
