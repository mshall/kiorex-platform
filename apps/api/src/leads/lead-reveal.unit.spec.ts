import { LINK_TEMPLATE_ID, OTP_TEMPLATE_ID, hashOtp, hashToken, linkMessage, newOtp, newToken, otpMessage, otpShapeOk, revealPageHtml, stateOf, tokenShapeOk } from './lead-reveal';

describe('secure enrolment delivery: pure rules', () => {
  it('tokens are 43 random url-safe characters, unique, and only their hash is derived', () => {
    const a = newToken(); const b = newToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/); expect(a).not.toBe(b); expect(tokenShapeOk(a)).toBe(true);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/); expect(hashToken(a)).not.toContain(a); expect(hashToken(a)).toBe(hashToken(a)); expect(hashToken(a)).not.toBe(hashToken(b));
    for (const bad of [undefined, null, 5, '', 'short', `${a}x`, `${a.slice(0, 42)}!`, '../../etc/passwd']) expect(tokenShapeOk(bad)).toBe(false);
  });
  it('phone codes are six digits (leading zeros kept) and only a salted hash is kept', () => {
    for (let i = 0; i < 200; i++) expect(newOtp()).toMatch(/^[0-9]{6}$/);
    expect(otpShapeOk('012345')).toBe(true); for (const bad of ['12345', '1234567', 'abcdef', '12 456', 123456, null]) expect(otpShapeOk(bad)).toBe(false);
    const t = hashToken(newToken()); const h = hashOtp(t, '123456');
    expect(h).toMatch(/^[0-9a-f]{64}$/); expect(h).not.toContain('123456'); expect(h).not.toBe(hashOtp(t, '123457')); expect(h).not.toBe(hashOtp(hashToken(newToken()), '123456'));
  });
  it('the console state of a link: none, sent, used, expired by the clock, revoked, locked', () => {
    const now = new Date('2026-11-28T10:00:00Z'); const future = new Date(now.getTime() + 1000); const past = new Date(now.getTime() - 1000);
    expect(stateOf(null, now)).toBe('NOT_SENT'); expect(stateOf({ status: 'ACTIVE', expiresAt: future }, now)).toBe('SENT'); expect(stateOf({ status: 'ACTIVE', expiresAt: past }, now)).toBe('EXPIRED');
    for (const s of ['REVEALED', 'REVOKED', 'LOCKED', 'EXPIRED']) expect(stateOf({ status: s, expiresAt: future }, now)).toBe(s);
  });
  it('the two messages exist in English and Arabic; the code is only in the phone message, the link only in the link message; the template ids are the draft-marked ones', () => {
    const url = 'https://api.example.test/api/v1/public/lead-enrolment#TOKEN';
    for (const l of ['en', 'ar'] as const) {
      expect(linkMessage(l, url).body).toContain(url); expect(linkMessage(l, url).body).not.toMatch(/kxe_/); expect(otpMessage(l, '123456').body).toContain('123456'); expect(otpMessage(l, '123456').body).not.toContain('http');
      expect(linkMessage(l, url).subject.length).toBeGreaterThan(3);
    }
    expect(linkMessage('ar', url).body).toMatch(/[؀-ۿ]/); expect(LINK_TEMPLATE_ID).toMatch(/^TODO_NEEDS_HUMAN_/); expect(OTP_TEMPLATE_ID).toMatch(/^TODO_NEEDS_HUMAN_/);
  });
  it('the page is one self-contained document: nonce on its script and style, no external resource, no inline handler, the token is read from the fragment and never from the query', () => {
    const html = revealPageHtml('NONCE123');
    expect(html.match(/<script nonce="NONCE123">/g)).toHaveLength(1); expect(html.match(/<style nonce="NONCE123">/g)).toHaveLength(1);
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=|<img|<iframe|\son[a-z]+="/i);
    expect(html).toContain('location.hash'); expect(html).not.toContain('location.search'); expect(html).toContain('history.replaceState'); expect(html).toContain("referrerPolicy:'no-referrer'"); expect(html).toContain('noindex');
    expect(html).toMatch(/dir=lang==='ar'\?'rtl':'ltr'/);
    expect(html).toContain('autocomplete="one-time-code"');
  });
});
