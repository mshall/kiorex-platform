import { canPublish, facilityStage, paidUnverified, type StageSignals } from './facility-stage';

const base: StageSignals = { hasWorkspace: false, credentialsVerified: false, paidSubscriptionActive: false };
describe('facility stage (inquiry, trial, verified, paid)', () => {
  it('a demo inquiry or join request without a workspace is an inquiry and is never publishable', () => {
    expect(facilityStage({ ...base, intent: 'DEMO' })).toBe('INQUIRY');
    expect(facilityStage({ ...base, intent: 'JOIN' })).toBe('INQUIRY');
    expect(canPublish({ ...base, intent: 'DEMO' })).toBe(false);
  });
  it('a workspace without verified credentials is a trial and is not published', () => {
    const s = { ...base, hasWorkspace: true };
    expect(facilityStage(s)).toBe('TRIAL'); expect(canPublish(s)).toBe(false);
  });
  it('verification alone makes a verified facility; a payment alone does not', () => {
    expect(facilityStage({ ...base, hasWorkspace: true, credentialsVerified: true })).toBe('VERIFIED');
    const paid = { ...base, hasWorkspace: true, paidSubscriptionActive: true };
    expect(facilityStage(paid)).toBe('TRIAL'); expect(canPublish(paid)).toBe(false); expect(paidUnverified(paid)).toBe(true);
  });
  it('verified plus an active paid subscription is paid and publishable', () => {
    const s = { ...base, hasWorkspace: true, credentialsVerified: true, paidSubscriptionActive: true };
    expect(facilityStage(s)).toBe('PAID'); expect(canPublish(s)).toBe(true); expect(paidUnverified(s)).toBe(false);
  });
  it('a suspension drops a paying facility back to trial and stops publication, while the subscription is still reported', () => {
    const s = { ...base, hasWorkspace: true, credentialsVerified: true, paidSubscriptionActive: true, suspended: true };
    expect(facilityStage(s)).toBe('TRIAL'); expect(canPublish(s)).toBe(false); expect(paidUnverified(s)).toBe(true);
  });
});
