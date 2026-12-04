import { governmentRegistryGate, governmentRegistryPanel, governmentRegistriesForKind } from './government-registry-gate';

describe('governmentRegistryGate (human confirmation)', () => {
  it('defaults to AWAITING_HUMAN_CONFIRMATION with live off', () => {
    const g = governmentRegistryGate('EMS', {});
    expect(g.integrationStatus).toBe('AWAITING_HUMAN_CONFIRMATION');
    expect(g.liveIntegrationAllowed).toBe(false);
    expect(g.humanVerificationRequired).toBe(true);
  });

  it('fixture advisory when KYC wire is on but founder live confirm is off', () => {
    const g = governmentRegistryGate('EDA', { KX_WIRE_KYC_LICENCE: 'true' });
    expect(g.integrationStatus).toBe('FIXTURE_ADVISORY_ONLY');
    expect(g.liveIntegrationAllowed).toBe(false);
    expect(g.humanVerificationRequired).toBe(true);
  });

  it('LIVE_ENABLED only when both wire and KX_GOV_REGISTRY_LIVE are set', () => {
    const g = governmentRegistryGate('MOH', { KX_WIRE_KYC_LICENCE: 'true', KX_GOV_REGISTRY_LIVE: 'true' });
    expect(g.integrationStatus).toBe('LIVE_ENABLED');
    expect(g.liveIntegrationAllowed).toBe(true);
    expect(g.humanVerificationRequired).toBe(true);
  });

  it('maps kinds to expected registries', () => {
    expect(governmentRegistriesForKind('PHARMACY')).toEqual(['EDA']);
    expect(governmentRegistriesForKind('LAB')).toEqual(['MOH']);
    expect(governmentRegistriesForKind('CLINIC')).toEqual(['EMS']);
    expect(governmentRegistryPanel('DENTAL', {}).every((r) => r.humanVerificationRequired)).toBe(true);
  });
});
