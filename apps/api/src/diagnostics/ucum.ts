/**
 * Unit-family table for the Diagnostic Wallet (ADR-076). A small, explicit subset of UCUM: only units with a fixed factor inside one
 * dimension are convertible. Conversion NEVER overwrites the original value or unit: callers keep `original` and add `normalised`.
 * Mass concentration and substance concentration are different families on purpose: converting mg/dL to mmol/L needs an analyte-specific
 * molar mass, so a value in one is NOT trended against a value in the other (it is shown separately with a reason). Unknown units have no family.
 * This is a data-model aid, not a clinically validated conversion service; pathologist sign-off of the table is a founder gate (NH-LB-005/027).
 */
export type UnitFamily = 'MASS_CONC' | 'SUBSTANCE_CONC' | 'CATALYTIC_CONC' | 'COUNT_CONC' | 'FRACTION' | 'RATIO' | 'TIME' | 'OTHER';
interface UnitDef { family: UnitFamily; canonical: string; /** value in canonical unit = value * factor */ factor: number }

const T: Record<string, UnitDef> = {};
const add = (family: UnitFamily, canonical: string, units: Record<string, number>) => { for (const [u, f] of Object.entries(units)) T[key(u)] = { family, canonical, factor: f }; };
/** Case-insensitive, whitespace-free, micro sign unified, so `µg/dL`, `ug/dl` and `μg / dL` are one unit. */
export function key(u: string): string { return u.normalize('NFKC').replace(/\s+/g, '').replace(/[µμ]/g, 'u').toLowerCase(); }

add('MASS_CONC', 'g/L', { 'g/L': 1, 'g/dL': 10, 'mg/L': 0.001, 'mg/dL': 0.01, 'ug/L': 0.000001, 'ug/dL': 0.00001, 'ng/mL': 0.000001, 'ng/dL': 0.00000001, 'pg/mL': 0.000000001, 'mg/mL': 1, 'ug/mL': 0.001 });
add('SUBSTANCE_CONC', 'mmol/L', { 'mmol/L': 1, 'umol/L': 0.001, 'nmol/L': 0.000001, 'pmol/L': 0.000000001, 'mol/L': 1000, 'meq/L': 1 });
add('CATALYTIC_CONC', 'U/L', { 'U/L': 1, 'IU/L': 1, 'kU/L': 1000, 'mU/L': 0.001, 'mIU/L': 0.001, 'uIU/mL': 1, 'uU/mL': 1 });
add('COUNT_CONC', '10*9/L', { '10*9/L': 1, '10^9/L': 1, 'x10^9/L': 1, '10*3/uL': 1, 'x10^3/uL': 1, 'k/uL': 1, '/uL': 0.001, '10*12/L': 1000, '10^12/L': 1000, 'x10^12/L': 1000, '10*6/uL': 1000, 'x10^6/uL': 1000, 'm/uL': 1000 });
add('FRACTION', '%', { '%': 1, 'percent': 1, 'fraction': 100 });
add('RATIO', 'ratio', { 'ratio': 1, 'inr': 1 });
add('TIME', 's', { 's': 1, 'sec': 1, 'min': 60 });

export interface UnitInfo { recognised: boolean; family: UnitFamily | null; canonical: string | null }
export function unitInfo(unit: string | null | undefined, ucumUnit?: string | null): UnitInfo {
  for (const u of [ucumUnit, unit]) {
    if (!u) continue;
    const d = T[key(u)];
    if (d) return { recognised: true, family: d.family, canonical: d.canonical };
  }
  return { recognised: false, family: null, canonical: null };
}

/** Convert within one family only. Returns null (never a guess) for unknown units or a family mismatch. */
export function toCanonical(value: number, unit: string | null | undefined, ucumUnit?: string | null): { value: number; unit: string; family: UnitFamily } | null {
  if (!Number.isFinite(value)) return null;
  for (const u of [ucumUnit, unit]) {
    if (!u) continue;
    const d = T[key(u)];
    if (d) return { value: Number((value * d.factor).toPrecision(12)), unit: d.canonical, family: d.family };
  }
  return null;
}
export const KNOWN_FAMILIES: UnitFamily[] = ['MASS_CONC', 'SUBSTANCE_CONC', 'CATALYTIC_CONC', 'COUNT_CONC', 'FRACTION', 'RATIO', 'TIME', 'OTHER'];
