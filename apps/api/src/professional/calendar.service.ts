import { Injectable } from '@nestjs/common';
import type { ProfessionalCalendarEntry } from '../prisma/generated/client';
import { Prisma } from '../prisma/generated/client';
import { badRequest, conflict, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { freeBusy, withinHours, type Hours, type Segment } from './availability';

type Tx = Prisma.TransactionClient;

export const CATEGORIES = ['APPOINTMENT', 'SURGERY', 'TELEMEDICINE', 'TRAVEL_CASE', 'NURSING', 'ON_CALL', 'EXTERNAL', 'PERSONAL_BLOCK'] as const;
export const HOLD_TTL_S = 600;
/** Minimum gap between two commitments at different facilities, unless the caller asks for more. */
export const TRAVEL_MIN = 30;
/** A source that has not reported for this long makes availability uncertain. */
export const SYNC_STALE_MS = 15 * 60_000;
const ACTIVE = ['HELD', 'CONFIRMED'];

export interface BookingRequest {
  practitionerId: string;
  source: string;
  sourceRef: string;
  category: string;
  orgRef?: string | null;
  facilityId?: string | null;
  startsAt: Date;
  endsAt: Date;
  prepMin?: number;
  recoveryMin?: number;
  holdTtlSeconds?: number;
  /** When the hold stops by a clock the source owns. Wins over holdTtlSeconds. */
  holdExpiresAt?: Date;
  /** Book as confirmed at once (a personal block, an already agreed commitment). */
  confirmed?: boolean;
  /** Refuse outside the practitioner's published hours. Not set where the source owns the hours (a clinic slot). */
  respectHours?: boolean;
  title?: string | null;
  actor: string;
}

/** The one writer of practitioner time. Every write takes the practitioner's advisory lock, and the database refuses an overlap even if a writer did not. */
@Injectable()
export class ProfessionalCalendarService {
  constructor(private readonly prisma: PrismaService) {}

  private async locked<T>(practitionerId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'procal:' + practitionerId}))`;
      await tx.professionalCalendarEntry.updateMany({ where: { practitionerId, state: 'HELD', holdExpiresAt: { lte: new Date() } }, data: { state: 'EXPIRED' } });
      return fn(tx);
    }, { maxWait: 15_000, timeout: 15_000 });
  }

  /** Active entries that collide with a window, counting travel time between different facilities. */
  private async clashes(tx: Tx, practitionerId: string, from: Date, to: Date, facilityId: string | null, exceptId?: string) {
    const margin = TRAVEL_MIN * 60_000;
    const near = await tx.professionalCalendarEntry.findMany({
      where: { practitionerId, state: { in: ACTIVE }, blockedFrom: { lt: new Date(to.getTime() + margin) }, blockedTo: { gt: new Date(from.getTime() - margin) }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    return near.filter((e) => {
      const gap = facilityId && e.facilityId && e.facilityId !== facilityId ? margin : 0;
      return e.blockedFrom.getTime() < to.getTime() + gap && e.blockedTo.getTime() > from.getTime() - gap;
    });
  }

  private async isUncertain(db: Tx | PrismaService, practitionerId: string): Promise<boolean> {
    const links = await db.professionalLink.findMany({ where: { practitionerId, requiresSync: true } });
    return links.some((l) => !l.lastSyncAt || Date.now() - l.lastSyncAt.getTime() > SYNC_STALE_MS);
  }

  private async hours(db: Tx | PrismaService, practitionerId: string, facilityId?: string | null): Promise<Hours[]> {
    return db.professionalWorkingHours.findMany({ where: { practitionerId, ...(facilityId ? { OR: [{ facilityId }, { facilityId: null }] } : {}) } });
  }

  private windows(r: BookingRequest) {
    if (Number.isNaN(r.startsAt.getTime()) || Number.isNaN(r.endsAt.getTime()) || r.endsAt <= r.startsAt) throw badRequest('INVALID_WINDOW', 'endsAt must be after startsAt');
    if (r.endsAt.getTime() - r.startsAt.getTime() > 31 * 86_400_000) throw badRequest('INVALID_WINDOW', 'A single commitment cannot exceed 31 days');
    return { blockedFrom: new Date(r.startsAt.getTime() - (r.prepMin ?? 0) * 60_000), blockedTo: new Date(r.endsAt.getTime() + (r.recoveryMin ?? 0) * 60_000) };
  }

  /**
   * Take (or move, for the same source reference) a hold. Idempotent: the same request returns the same row. A refusal changes nothing,
   * so a failed reschedule keeps the old time. High-consequence surgery is refused while availability is uncertain.
   */
  async hold(r: BookingRequest): Promise<{ entry: ProfessionalCalendarEntry; warnings: string[] }> {
    const w = this.windows(r);
    return this.locked(r.practitionerId, async (tx) => {
      const prior = await tx.professionalCalendarEntry.findUnique({ where: { source_sourceRef: { source: r.source, sourceRef: r.sourceRef } } });
      if (prior && prior.practitionerId !== r.practitionerId) throw conflict('REFERENCE_IN_USE', 'This reference already belongs to another commitment');
      const uncertain = await this.isUncertain(tx, r.practitionerId);
      const warnings = uncertain ? ['AVAILABILITY_UNCERTAIN'] : [];
      const same = prior && ACTIVE.includes(prior.state) && prior.startsAt.getTime() === r.startsAt.getTime() && prior.endsAt.getTime() === r.endsAt.getTime();
      if (same) return { entry: prior, warnings };
      if (uncertain && r.category === 'SURGERY') throw conflict('AVAILABILITY_UNKNOWN', 'A connected calendar has not reported recently; surgery cannot be reserved until it does');
      if (r.respectHours) {
        const hours = await this.hours(tx, r.practitionerId, r.facilityId);
        if (hours.length && !withinHours(hours, { from: r.startsAt, to: r.endsAt })) throw conflict('OUTSIDE_WORKING_HOURS', 'The practitioner does not work at that time');
      }
      if ((await this.clashes(tx, r.practitionerId, w.blockedFrom, w.blockedTo, r.facilityId ?? null, prior?.id)).length) {
        throw conflict('PRACTITIONER_NOT_AVAILABLE', 'The practitioner is not available at that time');
      }
      const confirmed = r.confirmed || (!!prior && prior.state === 'CONFIRMED');
      const data = {
        practitionerId: r.practitionerId, category: r.category, orgRef: r.orgRef ?? null, facilityId: r.facilityId ?? null,
        startsAt: r.startsAt, endsAt: r.endsAt, ...w, enforced: true, privateTitle: r.title ?? null,
        state: confirmed ? 'CONFIRMED' : 'HELD',
        holdExpiresAt: confirmed ? null : (r.holdExpiresAt ?? new Date(Date.now() + (r.holdTtlSeconds ?? HOLD_TTL_S) * 1000)),
      };
      const entry = prior
        ? await tx.professionalCalendarEntry.update({ where: { id: prior.id }, data })
        : await tx.professionalCalendarEntry.create({ data: { ...data, source: r.source, sourceRef: r.sourceRef, createdBy: r.actor } });
      return { entry, warnings };
    });
  }

  private async byRef(source: string, sourceRef: string) {
    return this.prisma.professionalCalendarEntry.findUnique({ where: { source_sourceRef: { source, sourceRef } } });
  }

  /** Confirm a hold. An expired hold is re-taken only if the time is still free. Repeating a confirm is harmless. */
  async confirm(source: string, sourceRef: string): Promise<ProfessionalCalendarEntry> {
    const found = await this.byRef(source, sourceRef);
    if (!found) throw notFound('COMMITMENT_NOT_FOUND', 'No commitment with this reference');
    return this.locked(found.practitionerId, async (tx) => {
      const e = await tx.professionalCalendarEntry.findUniqueOrThrow({ where: { id: found.id } });
      if (e.state === 'CONFIRMED') return e;
      if (e.state === 'CANCELLED') throw conflict('COMMITMENT_CANCELLED', 'The commitment was cancelled');
      if (e.state === 'EXPIRED' && (await this.clashes(tx, e.practitionerId, e.blockedFrom, e.blockedTo, e.facilityId, e.id)).length) {
        throw conflict('HOLD_EXPIRED', 'The hold expired and the time is no longer free');
      }
      return tx.professionalCalendarEntry.update({ where: { id: e.id }, data: { state: 'CONFIRMED', holdExpiresAt: null } });
    });
  }

  /** Idempotent; an unknown reference is not an error, so a retry after a lost answer is safe. */
  async cancel(source: string, sourceRef: string): Promise<{ cancelled: boolean }> {
    const found = await this.byRef(source, sourceRef);
    if (!found) return { cancelled: false };
    await this.locked(found.practitionerId, (tx) => tx.professionalCalendarEntry.update({ where: { id: found.id }, data: { state: 'CANCELLED', holdExpiresAt: null } }));
    return { cancelled: true };
  }

  /**
   * Record something that has already happened elsewhere (a booking made while the calendar was unreachable, an external busy block).
   * It is never refused: if it collides it is kept unenforced and shows up as a conflict.
   */
  async record(r: BookingRequest): Promise<{ entry: ProfessionalCalendarEntry; conflict: boolean }> {
    const w = this.windows(r);
    return this.locked(r.practitionerId, async (tx) => {
      const prior = await tx.professionalCalendarEntry.findUnique({ where: { source_sourceRef: { source: r.source, sourceRef: r.sourceRef } } });
      if (prior && prior.practitionerId !== r.practitionerId) throw conflict('REFERENCE_IN_USE', 'This reference already belongs to another commitment');
      const clash = (await this.clashes(tx, r.practitionerId, w.blockedFrom, w.blockedTo, r.facilityId ?? null, prior?.id)).length > 0;
      const data = { practitionerId: r.practitionerId, category: r.category, orgRef: r.orgRef ?? null, facilityId: r.facilityId ?? null, startsAt: r.startsAt, endsAt: r.endsAt, ...w, enforced: !clash, state: 'CONFIRMED', holdExpiresAt: null, privateTitle: r.title ?? null };
      const entry = prior
        ? await tx.professionalCalendarEntry.update({ where: { id: prior.id }, data })
        : await tx.professionalCalendarEntry.create({ data: { ...data, source: r.source, sourceRef: r.sourceRef, createdBy: r.actor } });
      return { entry, conflict: clash };
    });
  }

  private activeWhere(from: Date, to: Date) {
    return { blockedFrom: { lt: to }, blockedTo: { gt: from }, OR: [{ state: 'CONFIRMED' }, { state: 'HELD', holdExpiresAt: { gt: new Date() } }] };
  }

  entries(practitionerId: string, from: Date, to: Date) {
    return this.prisma.professionalCalendarEntry.findMany({ where: { practitionerId, ...this.activeWhere(from, to) }, orderBy: { startsAt: 'asc' } });
  }

  facilityEntries(facilityId: string, from: Date, to: Date) {
    return this.prisma.professionalCalendarEntry.findMany({ where: { facilityId, ...this.activeWhere(from, to) }, orderBy: { startsAt: 'asc' } });
  }

  /** Free/busy only: windows and a status. Safe to show to another organisation. */
  async availability(practitionerId: string, from: Date, to: Date, facilityId?: string): Promise<Segment[]> {
    if (!(to > from) || to.getTime() - from.getTime() > 62 * 86_400_000) throw badRequest('INVALID_WINDOW', 'Ask for at most 62 days');
    const [entries, hours, uncertain] = await Promise.all([this.entries(practitionerId, from, to), this.hours(this.prisma, practitionerId, facilityId), this.isUncertain(this.prisma, practitionerId)]);
    return freeBusy({ from, to }, entries.map((e) => ({ from: e.blockedFrom, to: e.blockedTo, held: e.state === 'HELD' })), hours, uncertain);
  }

  /** Overlapping pairs among active entries, from now on: the work list for a person. */
  async conflicts(practitionerId: string) {
    const rows = await this.entries(practitionerId, new Date(), new Date(Date.now() + 366 * 86_400_000));
    const out: Array<{ a: ProfessionalCalendarEntry; b: ProfessionalCalendarEntry }> = [];
    for (const a of rows.filter((x) => !x.enforced)) {
      for (const b of rows) if (b.id !== a.id && a.blockedFrom < b.blockedTo && a.blockedTo > b.blockedFrom && (b.enforced || a.id < b.id)) out.push({ a, b });
    }
    return out;
  }

  async setWorkingHours(practitionerId: string, rows: Array<{ facilityId?: string; weekday: number; startMinute: number; endMinute: number; timezone: string }>) {
    for (const r of rows) {
      if (r.endMinute <= r.startMinute) throw badRequest('INVALID_HOURS', 'Working hours must end after they start');
      try { new Intl.DateTimeFormat('en', { timeZone: r.timezone }); } catch { throw badRequest('INVALID_TIMEZONE', `Unknown time zone ${r.timezone}`); }
    }
    await this.prisma.$transaction([
      this.prisma.professionalWorkingHours.deleteMany({ where: { practitionerId } }),
      this.prisma.professionalWorkingHours.createMany({ data: rows.map((r) => ({ ...r, practitionerId })) }),
    ]);
    return this.prisma.professionalWorkingHours.findMany({ where: { practitionerId }, orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }] });
  }

  workingHours(practitionerId: string) {
    return this.prisma.professionalWorkingHours.findMany({ where: { practitionerId }, orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }] });
  }
}
