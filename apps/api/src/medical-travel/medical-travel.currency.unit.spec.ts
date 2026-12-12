import { convert, CurrencyMismatchError, exchangeDifference, liabilityProblems, sumSameCurrency, totalsByCurrency } from './medical-travel.currency';

const rate = { from: 'EUR', to: 'EGP', rate: '52.4375', source: 'central-bank-fixture', effectiveAt: '2026-12-10T00:00:00Z' };

describe('medical travel multicurrency', () => {
  it('never sums mixed currencies; totals stay per currency', () => {
    expect(() => sumSameCurrency([{ currency: 'EUR', minor: 100 }, { currency: 'EGP', minor: 100 }])).toThrow(CurrencyMismatchError);
    expect(sumSameCurrency([{ currency: 'EUR', minor: 100 }, { currency: 'EUR', minor: 50 }])).toEqual({ currency: 'EUR', minor: 150 });
    expect(totalsByCurrency([{ currency: 'EUR', minor: 100 }, { currency: 'EGP', minor: 7 }, { currency: 'EUR', minor: 1 }])).toEqual({ EUR: 101, EGP: 7 });
    expect(() => sumSameCurrency([{ currency: 'EUR', minor: 1.5 }])).toThrow();
  });
  it('converts exactly with a recorded rate, half away from zero, no floating point', () => {
    expect(convert({ currency: 'EUR', minor: 10_000 }, rate, '2026-12-11T00:00:00Z').to).toEqual({ currency: 'EGP', minor: 524_375 });
    expect(convert({ currency: 'EUR', minor: 1 }, { ...rate, rate: '0.5' }, '2026-12-11T00:00:00Z').to.minor).toBe(1);
    expect(convert({ currency: 'EUR', minor: -1 }, { ...rate, rate: '0.5' }, '2026-12-11T00:00:00Z').to.minor).toBe(-1);
  });
  it('refuses a wrong pair, bad or zero rate, missing source, or a rate effective after the transaction', () => {
    const m = { currency: 'EUR', minor: 100 };
    const at = '2026-12-11T00:00:00Z';
    expect(() => convert({ currency: 'USD', minor: 1 }, rate, at)).toThrow(CurrencyMismatchError);
    expect(() => convert(m, { ...rate, rate: '0' }, at)).toThrow('BAD_RATE');
    expect(() => convert(m, { ...rate, rate: '-3' }, at)).toThrow('BAD_RATE');
    expect(() => convert(m, { ...rate, source: ' ' }, at)).toThrow('RATE_SOURCE_REQUIRED');
    expect(() => convert(m, rate, '2026-12-01T00:00:00Z')).toThrow('RATE_NOT_YET_EFFECTIVE');
    expect(() => convert(m, { ...rate, to: 'EUR' }, at)).toThrow('BAD_RATE_PAIR');
  });
  it('a cross-currency supplier liability needs a matching conversion; the exchange difference is signed', () => {
    const at = '2026-12-11T00:00:00Z';
    const inv = { currency: 'EUR', minor: 10_000 };
    const conv = convert(inv, rate, at);
    expect(liabilityProblems({ supplierRef: 's', invoice: inv, settlement: { currency: 'EGP', minor: 524_375 } })).toEqual(['CONVERSION_REQUIRED']);
    expect(liabilityProblems({ supplierRef: 's', invoice: inv, settlement: conv.to, conversion: conv })).toEqual([]);
    expect(liabilityProblems({ supplierRef: 's', invoice: inv, settlement: { currency: 'EGP', minor: 1 }, conversion: conv })).toEqual(['CONVERSION_NOT_FOR_SETTLEMENT']);
    expect(liabilityProblems({ supplierRef: 's', invoice: inv, settlement: { currency: 'EUR', minor: 9_999 } })).toEqual(['SAME_CURRENCY_AMOUNT_DIFFERS']);
    expect(exchangeDifference(conv, { currency: 'EGP', minor: 525_000 })).toEqual({ currency: 'EGP', minor: 625 });
    expect(() => exchangeDifference(conv, { currency: 'EUR', minor: 1 })).toThrow(CurrencyMismatchError);
  });
});
