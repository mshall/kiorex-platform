import { cleanInterest, normalizeContact } from './launch-interest';

describe('launch interest input', () => {
  it('normalises Egyptian mobile numbers in every common spelling, including Arabic digits', () => {
    for (const raw of ['01012345678', '+201012345678', '00201012345678', '0101 234 5678', '٠١٠١٢٣٤٥٦٧٨']) expect(normalizeContact(raw)).toEqual({ kind: 'PHONE', value: '+201012345678' });
  });
  it('accepts an e-mail address and rejects everything else', () => {
    expect(normalizeContact('Sara@Example.com')).toEqual({ kind: 'EMAIL', value: 'sara@example.com' });
    for (const bad of ['', '12345', '01312345678', 'no at sign', 'a@b']) expect(normalizeContact(bad)).toBeNull();
  });
  it('requires explicit consent and a closed vocabulary', () => {
    const ok = { market: 'eg', service: 'lab', contact: '01012345678', consent: true };
    expect(cleanInterest(ok)).toMatchObject({ market: 'EG', service: 'lab', kind: 'LAUNCH', district: null, contactKind: 'PHONE', locale: 'ar' });
    expect(() => cleanInterest({ ...ok, consent: undefined })).toThrow(/Consent/);
    expect(() => cleanInterest({ ...ok, consent: 'true' })).toThrow(/Consent/);
    expect(() => cleanInterest({ ...ok, service: 'free text here' })).toThrow(/service/);
    expect(() => cleanInterest({ ...ok, market: 'Egypt' })).toThrow(/market/);
    expect(() => cleanInterest({ ...ok, district: '12 Tahrir St, flat 3' })).toThrow(/district/);
    expect(cleanInterest({ ...ok, district: 'Maadi', kind: 'COVERAGE', locale: 'en' })).toMatchObject({ district: 'maadi', kind: 'COVERAGE', locale: 'en' });
  });
});
