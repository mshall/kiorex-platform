/** Embedded discovery registry (no secrets). Source of truth remains workspace `_docs/insurance-2026-12-08/INSURANCE_PARTNER_REGISTRY.json`. */
export const PARTNER_REGISTRY = {
  updatedAt: '2026-12-08',
  disclaimer:
    'Registry entries do NOT imply a commercial relationship, sandbox access, certification, or live connectivity.',
  partners: [
    { partnerRef: 'nextcare', legalName: 'Nextcare', country: 'EG', roles: ['TPA'], priorityGroup: 'A', lifecycle: 'DISCOVERY', apiDocumentation: 'PARTNER_DOCUMENTATION_REQUIRED' },
    { partnerRef: 'mednet', legalName: 'MedNet', country: 'EG', roles: ['TPA'], priorityGroup: 'A', lifecycle: 'DISCOVERY', apiDocumentation: 'PARTNER_DOCUMENTATION_REQUIRED' },
    { partnerRef: 'globemed_egypt', legalName: 'GlobeMed Egypt', country: 'EG', roles: ['TPA', 'PBM'], priorityGroup: 'A', lifecycle: 'DISCOVERY', apiDocumentation: 'PARTNER_DOCUMENTATION_REQUIRED' },
    { partnerRef: 'curacel', legalName: 'Curacel Health', country: 'MULTI', roles: ['AGGREGATOR', 'CLAIMS_TECH'], priorityGroup: 'D', lifecycle: 'PUBLIC_DOCUMENTATION_AVAILABLE', apiDocumentation: 'PUBLIC_OPENAPI', adapterId: 'insurance.curacel_health', egyptPayerCoverage: 'COMMERCIALLY_UNVERIFIED', notes: 'Fixture adapter only until sandbox credentials.' },
    { partnerRef: 'uhia', legalName: 'Universal Health Insurance Authority', country: 'EG', roles: ['GOVERNMENT_PAYER'], priorityGroup: 'F', lifecycle: 'DISCOVERY', apiDocumentation: 'PARTNER_DOCUMENTATION_REQUIRED', notes: 'Extension points only.' },
  ],
} as const;
