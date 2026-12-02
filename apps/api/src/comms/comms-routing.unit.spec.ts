import { route } from './comms-routing';
import { checkVariables, render, templateOf } from './comms-templates';

const NOW = Date.parse('2027-01-10T10:00:00Z');
const base = { addresses: { WHATSAPP: true, SMS: true, EMAIL: true, PUSH: true }, suppressions: [], quietUntil: () => null, now: NOW } as const;

describe('ADR-101 routing engine (pure)', () => {
  it('uses the purpose chain, the request restriction and the recipient preference inside the chain', () => {
    expect(route({ ...base, purpose: 'OTP' })).toEqual({ kind: 'SEND', chain: ['WHATSAPP', 'SMS'] });
    expect(route({ ...base, purpose: 'OTP', restriction: ['SMS'] })).toEqual({ kind: 'SEND', chain: ['SMS'] });
    expect(route({ ...base, purpose: 'APPOINTMENT_CONFIRMATION', preferred: ['EMAIL'] })).toEqual({ kind: 'SEND', chain: ['EMAIL', 'WHATSAPP', 'SMS'] });
  });
  it('no address on any chain channel = NO_ROUTE; unavailable channels are skipped', () => {
    expect(route({ ...base, purpose: 'RECEIPT', addresses: { SMS: true } })).toEqual({ kind: 'SUPPRESSED', reason: 'NO_ROUTE' });
    expect(route({ ...base, purpose: 'OTP', unavailable: ['WHATSAPP'] })).toEqual({ kind: 'SEND', chain: ['SMS'] });
  });
  it('a STOP removes the channel for a reminder but never for OTP or SAFETY; a hard bounce removes e-mail for every class', () => {
    const stop = [{ channel: 'ALL' as const, reason: 'STOP' as const }];
    expect(route({ ...base, purpose: 'APPOINTMENT_REMINDER', suppressions: stop })).toEqual({ kind: 'SUPPRESSED', reason: 'RECIPIENT_OPTED_OUT' });
    expect(route({ ...base, purpose: 'OTP', suppressions: stop }).kind).toBe('SEND');
    expect(route({ ...base, purpose: 'SAFETY_ALERT', suppressions: stop }).kind).toBe('SEND');
    expect(route({ ...base, purpose: 'ACCOUNT_SECURITY', suppressions: [{ channel: 'EMAIL', reason: 'BOUNCE' }] })).toEqual({ kind: 'SEND', chain: ['SMS'] });
    expect(route({ ...base, purpose: 'REPORT_DELIVERY', suppressions: [{ channel: 'EMAIL', reason: 'COMPLAINT' }] })).toEqual({ kind: 'SUPPRESSED', reason: 'ADDRESS_SUPPRESSED' });
  });
  it('MARKETING is one channel and never falls back', () => {
    const r = route({ ...base, purpose: 'MARKETING' }); expect(r.kind === 'SEND' && r.chain.length).toBe(1);
  });
  it('quiet hours schedule a RESPECT purpose; OTP and SAFETY bypass; notBefore schedules too', () => {
    const q = () => NOW + 3600_000;
    expect(route({ ...base, purpose: 'APPOINTMENT_REMINDER', quietUntil: q })).toEqual({ kind: 'SCHEDULED', chain: ['WHATSAPP', 'SMS'], at: NOW + 3600_000 });
    expect(route({ ...base, purpose: 'OTP', quietUntil: q }).kind).toBe('SEND');
    expect(route({ ...base, purpose: 'SAFETY_ALERT', quietUntil: q }).kind).toBe('SEND');
    expect(route({ ...base, purpose: 'RECEIPT', notBefore: NOW + 60_000 })).toMatchObject({ kind: 'SCHEDULED', at: NOW + 60_000 });
  });
});

describe('ADR-101 template registry', () => {
  it('renders EN and AR with optional parts, refuses missing, undeclared and mistyped variables', () => {
    const t = templateOf('clinic.appointment_reminder')!;
    expect(render(t, 'en', { orgName: 'Nile Clinic', date: '12 Jan', time: '10:00' }).text).toBe('Reminder: your appointment at Nile Clinic is on 12 Jan at 10:00.');
    expect(render(t, 'en', { orgName: 'Nile Clinic', professionalName: 'Dr Sara', date: '12 Jan', time: '10:00' }).text).toContain('with Dr Sara');
    expect(render(t, 'ar', { orgName: 'عيادة النيل', date: '12 يناير', time: '10:00' }).text).toContain('عيادة النيل');
    expect(checkVariables(t, { orgName: 'x', date: 'd' })).toMatchObject({ code: 'TEMPLATE_VARIABLE_MISSING' });
    expect(checkVariables(t, { orgName: 'x', date: 'd', time: 't', diagnosis: 'y' })).toMatchObject({ code: 'TEMPLATE_VARIABLE_NOT_ALLOWED' });
    expect(checkVariables(templateOf('kiorex.otp')!, { code: '12 34' })).toMatchObject({ code: 'TEMPLATE_VARIABLE_NOT_ALLOWED' });
    expect(templateOf('lab.result_ready')!.text.en).not.toMatch(/\{(value|test|result)/);
  });
});
