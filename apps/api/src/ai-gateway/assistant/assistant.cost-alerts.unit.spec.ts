import { alertCopy, crossedThreshold, formatEgpFromMinor, parseAlertEmails, parseAlertPhones, warnAtBp } from './assistant.cost-alerts';

describe('assistant cost-cap alerts', () => {
  it('formats 10_000 EGP from 1_000_000 minor units', () => {
    expect(formatEgpFromMinor(1_000_000).replace(/[^\d]/g, '')).toBe('10000');
  });

  it('detects crossing the warn threshold once', () => {
    const cap = 1_000_000;
    expect(crossedThreshold(700_000, 799_999, cap, 8000)).toBe(false);
    expect(crossedThreshold(799_999, 800_000, cap, 8000)).toBe(true);
    expect(crossedThreshold(800_000, 900_000, cap, 8000)).toBe(false);
  });

  it('parses recipients and builds clear EN/AR messages', () => {
    expect(parseAlertEmails('a@x.com, bad, b@y.org')).toEqual(['a@x.com', 'b@y.org']);
    expect(parseAlertPhones('+201012345678, 010, +971501234567')).toEqual(['+201012345678', '+971501234567']);
    expect(warnAtBp('9000')).toBe(9000);
    const en = alertCopy({ kind: 'TRIPPED', market: 'EG', costMinor: 1_000_000, capMinor: 1_000_000, locale: 'en' });
    expect(en.body).toMatch(/10/);
    expect(en.subject).toMatch(/Breaker/);
    const ar = alertCopy({ kind: 'WARN', market: 'EG', costMinor: 800_000, capMinor: 1_000_000, locale: 'ar' });
    expect(ar.subject).toMatch(/تنبيه/);
    expect(ar.body).toMatch(/سقف/);
  });
});
