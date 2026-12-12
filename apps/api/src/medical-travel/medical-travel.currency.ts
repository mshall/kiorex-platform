/** Pure multicurrency rules for agency packages, supplier liabilities and settlement. Integer minor units only; no I/O.
 *  Money in different currencies is never summed. A conversion needs a recorded rate with its source and effective time. */

export interface Money { currency: string; minor: number }
export interface RateRecord { from: string; to: string; /** units of `to` per 1 unit of `from`, as a decimal string */ rate: string; source: string; effectiveAt: string }

const CCY = /^[A-Z]{3}$/;

export class CurrencyMismatchError extends Error {
  readonly expected: string;
  readonly got: string;
  constructor(expected: string, got: string) { super(`CURRENCY_MISMATCH:${expected}:${got}`); this.expected = expected; this.got = got; }
}

const isMinor = (n: number) => Number.isSafeInteger(n);

/** Sums amounts of ONE currency; mixing currencies throws instead of producing a meaningless number. */
export function sumSameCurrency(amounts: Money[]): Money | null {
  if (!amounts.length) return null;
  const currency = amounts[0].currency;
  if (!CCY.test(currency)) throw new Error('BAD_CURRENCY');
  let minor = 0;
  for (const a of amounts) {
    if (a.currency !== currency) throw new CurrencyMismatchError(currency, a.currency);
    if (!isMinor(a.minor)) throw new Error('NON_INTEGER_MINOR');
    minor += a.minor;
  }
  if (!isMinor(minor)) throw new Error('OVERFLOW');
  return { currency, minor };
}

/** Totals per currency, for display: never one blended figure. */
export function totalsByCurrency(amounts: Money[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of amounts) {
    if (!CCY.test(a.currency) || !isMinor(a.minor)) throw new Error('BAD_MONEY');
    out[a.currency] = (out[a.currency] ?? 0) + a.minor;
  }
  return out;
}

const DEC = /^\d+(\.\d{1,8})?$/;
/** Exact decimal multiply of an integer by a decimal string, rounded half away from zero; no floating point. */
function mulRate(minor: number, rate: string): number {
  const [i, f = ''] = rate.split('.');
  const scale = 10n ** BigInt(f.length);
  const num = BigInt(minor) * (BigInt(i) * scale + BigInt(f || '0'));
  const neg = num < 0n; const abs = neg ? -num : num;
  const q = (abs * 2n + scale) / (scale * 2n);
  const r = Number(neg ? -q : q);
  if (!isMinor(r)) throw new Error('OVERFLOW');
  return r;
}

export interface Conversion { from: Money; to: Money; rate: RateRecord }

/** Converts with an explicit, auditable rate. Refuses a rate for another pair, a malformed or zero rate, a missing source, or one effective after the transaction. */
export function convert(m: Money, rate: RateRecord, asOf: string): Conversion {
  if (rate.from !== m.currency) throw new CurrencyMismatchError(rate.from, m.currency);
  if (!CCY.test(rate.to) || rate.to === rate.from) throw new Error('BAD_RATE_PAIR');
  if (!DEC.test(rate.rate) || /^0+(\.0+)?$/.test(rate.rate)) throw new Error('BAD_RATE');
  if (!rate.source.trim()) throw new Error('RATE_SOURCE_REQUIRED');
  if (Number.isNaN(Date.parse(rate.effectiveAt)) || Date.parse(rate.effectiveAt) > Date.parse(asOf)) throw new Error('RATE_NOT_YET_EFFECTIVE');
  if (!isMinor(m.minor)) throw new Error('NON_INTEGER_MINOR');
  return { from: m, to: { currency: rate.to, minor: mulRate(m.minor, rate.rate) }, rate };
}

export interface SupplierLiability { supplierRef: string; invoice: Money; settlement: Money; conversion?: Conversion }

/** A supplier invoiced in one currency and settled in another needs a conversion record that matches both sides exactly; otherwise it is not settleable. */
export function liabilityProblems(l: SupplierLiability): string[] {
  const p: string[] = [];
  if (l.invoice.currency === l.settlement.currency) {
    if (l.invoice.minor !== l.settlement.minor) p.push('SAME_CURRENCY_AMOUNT_DIFFERS');
    return p;
  }
  if (!l.conversion) return ['CONVERSION_REQUIRED'];
  if (l.conversion.from.currency !== l.invoice.currency || l.conversion.from.minor !== l.invoice.minor) p.push('CONVERSION_NOT_FOR_INVOICE');
  if (l.conversion.to.currency !== l.settlement.currency || l.conversion.to.minor !== l.settlement.minor) p.push('CONVERSION_NOT_FOR_SETTLEMENT');
  return p;
}

/** Exchange difference between the converted booked amount and what was actually settled; positive means more was paid than booked. */
export function exchangeDifference(booked: Conversion, settled: Money): Money {
  if (booked.to.currency !== settled.currency) throw new CurrencyMismatchError(booked.to.currency, settled.currency);
  return { currency: settled.currency, minor: settled.minor - booked.to.minor };
}
