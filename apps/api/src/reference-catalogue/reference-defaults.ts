import { LOINC_REQUIRED_NOTICE, type ReferenceCatalogueKind } from '@kiorex/contracts';

/**
 * The two catalogue rows (configuration, never content). The migration inserts them; the service recreates a missing one with the same values, so a restored or truncated database still has both.
 * DRAFT WORDING: the EDA attribution and disclaimer await counsel review (launch guide LG-REF-04). The LOINC notice is the licence text, verbatim, from the contracts package.
 */
export const CATALOGUE_DEFAULTS: Record<ReferenceCatalogueKind, { id: string; kind: ReferenceCatalogueKind; name: string; nameAr: string; attributionText: string; exportAllowed: boolean }> = {
  DRUG_EG: {
    id: 'rc_drug_eg', kind: 'DRUG_EG', name: 'Registered medicines (Egyptian Drug Authority)', nameAr: 'المستحضرات الدوائية المسجلة (هيئة الدواء المصرية)', exportAllowed: false,
    attributionText: 'Source: registered products as published by the Egyptian Drug Authority (EDA), shown as of the date recorded with each import. Registration data does not prove that a given pack is genuine and is not a clearance to dispense. Always confirm the product and its price on the pack and in the official EDA search.',
  },
  LAB_LOINC: { id: 'rc_lab_loinc', kind: 'LAB_LOINC', name: 'Laboratory tests (LOINC)', nameAr: 'الفحوص المعملية (LOINC)', exportAllowed: true, attributionText: LOINC_REQUIRED_NOTICE },
};
