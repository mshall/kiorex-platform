/**
 * Depth Master 06.04: the one chronological patient view. Pure rules, no I/O.
 * - One person per view: an item of another person never appears (no cross-person results, whatever phone or name matches).
 * - Versions of the same source collapse to the LATEST version; the older ones stay as attributable history (a correction is preserved, never overwritten).
 * - Every item names its source facility (originating ownership is kept) and a closed next-action code the app turns into wording.
 */
export const CATEGORIES = ['VISITS', 'CARE_PLANS', 'RESULTS', 'IMAGING', 'PRESCRIPTIONS', 'DISPENSING', 'RECEIPTS', 'FOLLOW_UPS'] as const;
export type Category = (typeof CATEGORIES)[number];
export const SOURCE_TYPES = ['CLINIC', 'LAB', 'RADIOLOGY', 'PHARMACY', 'MARKETPLACE', 'PATIENT'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/** The person a record belongs to: the account holder or one dependant. Never derived from a phone number. */
export const personRef = (sub: string, dependantId?: string | null): string => (dependantId ? `dep:${dependantId}` : `sub:${sub}`);

export interface RawItem {
  id: string;
  category: Category;
  person: string;
  /** Same source across versions, for example `lab:<reportId>`. */
  groupKey: string;
  version: number;
  at: Date;
  status: string;
  sourceType: SourceType;
  /** The originating facility, opaque id (clinic id, lab id, pharmacy id). */
  facilityRef: string | null;
  title?: string | null;
}

export type NextAction =
  | 'ATTEND_VISIT' | 'COMPLETE_PAYMENT' | 'REBOOK' | 'READ_CORRECTED_VERSION' | 'DISCUSS_WITH_DOCTOR' | 'DO_NOT_RELY_ASK_PROVIDER' | 'WAIT_FOR_RESULT'
  | 'CHOOSE_PHARMACY' | 'ASK_PRESCRIBER' | 'COLLECT_ORDER' | 'CHECK_REMAINING' | 'BOOK_FOLLOW_UP' | 'NONE';

export interface HistoryEntry { id: string; version: number; at: string; status: string }
export interface TimelineItem {
  id: string; category: Category; version: number; at: string; status: string; sourceType: SourceType; facilityRef: string | null; title: string | null;
  corrected: boolean; history: HistoryEntry[]; nextAction: NextAction;
}

/** Closed rules only: wording, language and any clinical advice stay with the provider; this only points to the next screen. */
export function nextActionFor(category: Category, status: string, corrected: boolean): NextAction {
  switch (category) {
    case 'VISITS':
      if (status === 'CONFIRMED' || status === 'PENDING_CLINIC' || status === 'CHECKED_IN') return 'ATTEND_VISIT';
      if (status === 'HELD') return 'COMPLETE_PAYMENT';
      if (status === 'CANCELLED' || status === 'NO_SHOW' || status === 'EXPIRED') return 'REBOOK';
      return 'NONE';
    case 'RESULTS':
    case 'IMAGING':
      if (status === 'WITHDRAWN') return 'DO_NOT_RELY_ASK_PROVIDER';
      if (status === 'PENDING' || status === 'CONFIRMED' || status === 'SUBMITTED' || status === 'COLLECTED') return 'WAIT_FOR_RESULT';
      return corrected ? 'READ_CORRECTED_VERSION' : 'DISCUSS_WITH_DOCTOR';
    case 'PRESCRIPTIONS':
      if (status === 'CANCELLED' || status === 'SUPERSEDED') return 'ASK_PRESCRIBER';
      return status === 'ACTIVE' ? 'CHOOSE_PHARMACY' : 'NONE';
    case 'DISPENSING':
      if (status === 'READY' || status === 'OUT_FOR_DELIVERY') return 'COLLECT_ORDER';
      if (status === 'PARTIALLY_FULFILLED' || status === 'PARTIAL_REVIEW') return 'CHECK_REMAINING';
      return 'NONE';
    case 'FOLLOW_UPS':
      return status === 'SCHEDULED' ? 'BOOK_FOLLOW_UP' : 'NONE';
    case 'CARE_PLANS':
      return status === 'REQUESTED' ? 'WAIT_FOR_RESULT' : 'NONE';
    default:
      return 'NONE';
  }
}

export interface TimelineOptions {
  /** The person being viewed (the active person). */
  person: string;
  /** Categories the viewer may see; null = all (the person themself or a guardian). */
  categories?: ReadonlySet<Category> | null;
  /** Only these item ids (a share link); null = no restriction. */
  onlyIds?: ReadonlySet<string> | null;
  order?: 'DESC' | 'ASC';
}

export function buildTimeline(raw: readonly RawItem[], o: TimelineOptions): TimelineItem[] {
  const groups = new Map<string, RawItem[]>();
  for (const r of raw) {
    if (r.person !== o.person) continue; // the hard wall: another person's record is never even grouped
    if (o.categories && !o.categories.has(r.category)) continue;
    const g = groups.get(`${r.category}|${r.groupKey}`);
    if (g) g.push(r); else groups.set(`${r.category}|${r.groupKey}`, [r]);
  }
  const out: TimelineItem[] = [];
  for (const versions of groups.values()) {
    const sorted = [...versions].sort((a, b) => b.version - a.version || b.at.getTime() - a.at.getTime());
    const cur = sorted[0]!;
    // a share exposes exactly the items it names: when the LATEST version is not named, nothing of that source is shown (an older, wrong version must never leak)
    if (o.onlyIds && !o.onlyIds.has(cur.id)) continue;
    const history = sorted.slice(1).map((h) => ({ id: h.id, version: h.version, at: h.at.toISOString(), status: h.status }));
    const corrected = history.length > 0;
    out.push({ id: cur.id, category: cur.category, version: cur.version, at: cur.at.toISOString(), status: cur.status, sourceType: cur.sourceType, facilityRef: cur.facilityRef, title: cur.title ?? null, corrected, history, nextAction: nextActionFor(cur.category, cur.status, corrected) });
  }
  const dir = o.order === 'ASC' ? 1 : -1;
  return out.sort((a, b) => dir * (Date.parse(a.at) - Date.parse(b.at)) || a.id.localeCompare(b.id));
}
