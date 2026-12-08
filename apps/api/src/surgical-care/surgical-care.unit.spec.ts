import { surgicalAiGuard as ai, surgicalJourney as journey, surgicalPackage as pkg, surgicalReadiness as readiness } from '@kiorex/engines';

describe('surgical-care domain wiring (engines 0.19.0)', () => {
  it('refuses procedure confirmation without readiness and clinical consent', () => {
    expect(() =>
      journey.assertJourneyTransition({
        from: 'MEDICAL_READINESS_PENDING',
        to: 'PROCEDURE_CONFIRMED',
        actor: 'CLINICIAN',
        medicalReadiness: 'PENDING',
        clinicalConsentRecorded: true,
      }),
    ).toThrow(
      expect.objectContaining({ code: 'JOURNEY_READINESS_REQUIRED' }),
    );
    expect(() =>
      journey.assertJourneyTransition({
        from: 'MEDICAL_READINESS_PENDING',
        to: 'PROCEDURE_CONFIRMED',
        actor: 'CLINICIAN',
        medicalReadiness: 'APPROVED',
        clinicalConsentRecorded: false,
      }),
    ).toThrow(
      expect.objectContaining({ code: 'JOURNEY_CLINICAL_CONSENT_REQUIRED' }),
    );
  });

  it('keeps medical necessities non-optional and freezes accepted quotations', () => {
    const components: pkg.PackageComponent[] = [
      {
        componentId: 'surg',
        kind: 'MEDICAL',
        description: 'Surgeon fee',
        responsibleProviderRef: 'h1',
        quantity: 1,
        unitPriceMinor: 50_000,
        currency: 'EGP',
        inclusion: 'INCLUDED',
        clinicallyNecessary: true,
        mandatory: true,
        settlementRecipientRef: 'h1',
        availability: 'AVAILABLE',
      },
    ];
    expect(() =>
      pkg.validateComponents([{ ...components[0]!, inclusion: 'OPTIONAL', mandatory: false }], 'EGP'),
    ).toThrow(
      expect.objectContaining({ code: 'PACKAGE_NECESSITY_NOT_OPTIONAL' }),
    );
    const published = pkg.publishTemplate({
      templateId: 't1',
      version: 1,
      operatingModel: 'MEDICAL_ONLY',
      market: 'EG',
      procedureRef: 'p1',
      status: 'COMMERCIAL_APPROVED',
      components,
      currency: 'EGP',
      validFrom: '2026-01-01',
      immutable: false,
    });
    const q = pkg.issueQuotation({
      quotationId: 'q1',
      caseRef: 'c1',
      template: published,
      depositRequiredMinor: 5_000,
      validUntil: '2026-12-31',
      issuedAt: '2026-12-08',
      medicalApprovalBy: 'md1',
    });
    const accepted = pkg.acceptQuotation(q, '2026-12-09', 'PATIENT');
    expect(accepted.frozen).toBe(true);
    expect(accepted.status).toBe('ACCEPTED');
  });

  it('blocks hotel diagnosis access and AI surgery suitability', () => {
    expect(() => readiness.assertPartnerMayAccessDocument('ACCOMMODATION', 'DIAGNOSIS')).toThrow(
      expect.objectContaining({ code: 'PARTNER_DOCUMENT_DENIED' }),
    );
    const d = ai.decideAiAssist({ intent: 'DETERMINE_SURGICAL_SUITABILITY', role: 'PATIENT' });
    expect(d.allowed).toBe(false);
  });
});
