/**
 * Multi-lab matching and comparison (ADR-077). The ranking is a pure function of clinical and patient facts. The commission rate is NOT an
 * input: `LabCandidate` has no such field, and `rankLabs` additionally strips any foreign property it was handed, so the order cannot depend
 * on it (proved by a test that varies the rate). Rule order, each rule only breaks ties of the one above it:
 *   1 complete coverage of the requested tests   2 clinical suitability   3 patient choice   4 lowest total cost   5 fastest turnaround
 *   6 fewest visits   7 sample integrity   8 labId (deterministic, arbitrary, never money).
 * Unknown values (turnaround, distance) rank AFTER known ones: unknown is never treated as fast or near.
 */
export interface LabCandidate {
  labId: string; name: string;
  /** requested test code -> price in minor units this lab charges. Missing key = the lab does not offer it. */
  prices: Record<string, number>;
  collectionFeeMinor?: number;
  turnaroundHours?: Record<string, number>; // per test; the slowest governs
  homeCollection?: boolean;
  /** tests this lab can only process together with a coordinated panel elsewhere (specimen requirements) */
  coordinatedWith?: Record<string, string[]>;
  distanceKm?: number | null;
  visits?: number; // 1 when every test is collected in one visit
  sampleIntegrityRisk?: number; // 0 lowest risk; derived from transport/stability, lower is better
  /** clinical suitability facts: tests this lab flags as not suitable for the patient context (e.g. restricted, requires fasting not honoured) */
  unsuitable?: string[];
}
export interface MatchRequest { testCodes: string[]; wantsHome?: boolean; maxDistanceKm?: number; preferredLabId?: string }
export interface RankedLab { labId: string; name: string; rank: number; coverage: 'COMPLETE'; totalMinor: number; testsMinor: number; collectionFeeMinor: number; turnaroundHours: number | null; distanceKm: number | null; visits: number; reasons: string[] }
export interface PartialLab { labId: string; name: string; covers: string[]; missing: string[] }
export interface MatchResult { ranked: RankedLab[]; partial: PartialLab[]; split: { allowed: boolean; reason: 'NOT_NEEDED' | 'COORDINATED_PROCESSING' | 'NO_COVERAGE' | 'PATIENT_MUST_CHOOSE'; plan?: { labId: string; testCodes: string[] }[] }; order: string[] }

const unknownLast = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? Number.POSITIVE_INFINITY : v);

export function rankLabs(req: MatchRequest, input: LabCandidate[]): MatchResult {
  const tests = [...new Set(req.testCodes)];
  // defence in depth: only the declared fields reach the comparator (a stray commission field on the object is never read)
  const cands: LabCandidate[] = input.map((c) => ({ labId: c.labId, name: c.name, prices: c.prices, collectionFeeMinor: c.collectionFeeMinor, turnaroundHours: c.turnaroundHours, homeCollection: c.homeCollection, coordinatedWith: c.coordinatedWith, distanceKm: c.distanceKm, visits: c.visits, sampleIntegrityRisk: c.sampleIntegrityRisk, unsuitable: c.unsuitable }));
  const complete: LabCandidate[] = []; const partial: PartialLab[] = [];
  for (const c of cands) {
    const covers = tests.filter((t) => Number.isFinite(c.prices[t]));
    if (covers.length === tests.length && tests.length) complete.push(c);
    else if (covers.length) partial.push({ labId: c.labId, name: c.name, covers, missing: tests.filter((t) => !covers.includes(t)) });
  }
  const suitable = complete.filter((c) => !(c.unsuitable ?? []).some((t) => tests.includes(t)));
  const choice = suitable.filter((c) => (!req.wantsHome || c.homeCollection) && (req.maxDistanceKm === undefined || (c.distanceKm !== null && c.distanceKm !== undefined && c.distanceKm <= req.maxDistanceKm)));
  const view = (c: LabCandidate) => {
    const testsMinor = tests.reduce((s, t) => s + c.prices[t], 0);
    const fee = req.wantsHome ? c.collectionFeeMinor ?? 0 : 0;
    const tat = tests.map((t) => c.turnaroundHours?.[t]).filter((x): x is number => typeof x === 'number');
    return { c, testsMinor, fee, total: testsMinor + fee, tat: tat.length === tests.length ? Math.max(...tat) : null };
  };
  const rows = choice.map(view).sort((a, b) =>
    (req.preferredLabId ? Number(b.c.labId === req.preferredLabId) - Number(a.c.labId === req.preferredLabId) : 0) // 3 patient choice
    || a.total - b.total // 4
    || unknownLast(a.tat) - unknownLast(b.tat) // 5
    || (a.c.visits ?? 1) - (b.c.visits ?? 1) // 6
    || unknownLast(a.c.sampleIntegrityRisk) - unknownLast(b.c.sampleIntegrityRisk) // 7
    || (a.c.labId < b.c.labId ? -1 : a.c.labId > b.c.labId ? 1 : 0)); // 8
  const ranked: RankedLab[] = rows.map((r, i) => ({ labId: r.c.labId, name: r.c.name, rank: i + 1, coverage: 'COMPLETE', totalMinor: r.total, testsMinor: r.testsMinor, collectionFeeMinor: r.fee, turnaroundHours: r.tat, distanceKm: r.c.distanceKm ?? null, visits: r.c.visits ?? 1, reasons: reasonsOf(r, i, rows, req) }));
  // splitting: never automatic. Offered as a plan the patient must confirm, and refused outright when specimen requirements need coordinated processing.
  let split: MatchResult['split'] = { allowed: false, reason: 'NOT_NEEDED' };
  if (!ranked.length) {
    const covered = new Set(partial.flatMap((p) => p.covers));
    if (!tests.every((t) => covered.has(t))) split = { allowed: false, reason: 'NO_COVERAGE' };
    else if (cands.some((c) => tests.some((t) => (c.coordinatedWith?.[t] ?? []).some((o) => tests.includes(o) && !Number.isFinite(c.prices[o]))))) split = { allowed: false, reason: 'COORDINATED_PROCESSING' };
    else {
      const plan: { labId: string; testCodes: string[] }[] = []; const left = new Set(tests);
      for (const p of [...partial].sort((a, b) => b.covers.length - a.covers.length || (a.labId < b.labId ? -1 : 1))) { const take = p.covers.filter((t) => left.has(t)); if (take.length) { plan.push({ labId: p.labId, testCodes: take }); take.forEach((t) => left.delete(t)); } }
      split = { allowed: true, reason: 'PATIENT_MUST_CHOOSE', plan };
    }
  }
  return { ranked, partial: partial.sort((a, b) => b.covers.length - a.covers.length || (a.labId < b.labId ? -1 : 1)), split, order: ranked.map((r) => r.labId) };
}
function reasonsOf(r: { c: LabCandidate; total: number; tat: number | null }, i: number, rows: { total: number; tat: number | null }[], req: MatchRequest): string[] {
  const out = ['COMPLETE_COVERAGE'];
  if (req.preferredLabId === r.c.labId) out.push('PATIENT_CHOICE');
  if (r.total === Math.min(...rows.map((x) => x.total))) out.push('LOWEST_TOTAL_COST');
  if (r.tat !== null && r.tat === Math.min(...rows.map((x) => unknownLast(x.tat)))) out.push('FASTEST_TURNAROUND');
  void i;
  return out;
}
