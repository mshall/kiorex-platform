import { authoritativeEconomics } from './authoritative-economics';

const line = (id: string, kind: 'MEDICAL' | 'NON_MEDICAL', recipient: string, price: number) => ({
  lineId: id, componentId: id, kind, description: id, responsibleProviderRef: recipient, quantity: 1, unitPriceMinor: price, currency: 'USD', inclusion: 'INCLUDED', mandatory: true, settlementRecipientRef: recipient, availability: 'AVAILABLE',
});
const q = { quotationId: 'q1', caseId: 'c1', status: 'ACCEPTED', frozen: true, currency: 'USD', patientPayableMinor: 300_000, linesJson: [line('a', 'MEDICAL', 'h1', 250_000), line('b', 'NON_MEDICAL', 'hotel', 50_000)] };

describe('E3 authoritative surgical economics (platform)', () => {
  it('refuses a draft or unfrozen quotation', () => {
    expect(() => authoritativeEconomics({ ...q, status: 'ISSUED' })).toThrow(expect.objectContaining({ code: 'QUOTATION_NOT_AUTHORITATIVE' }));
    expect(() => authoritativeEconomics({ ...q, frozen: false })).toThrow(expect.objectContaining({ code: 'QUOTATION_NOT_AUTHORITATIVE' }));
  });
  it('labels fee, collected amounts and margin unknown when there is no contract or ledger source — never zero', () => {
    const e = authoritativeEconomics(q);
    expect(e.gmv).toMatchObject({ valueMinor: 300_000, provenance: 'AUTHORIZED_QUOTATION' });
    expect(e.contractedPlatformFee).toMatchObject({ valueMinor: null, provenance: 'UNKNOWN' });
    expect(e.collectedPlatformRevenue.valueMinor).toBeNull();
    expect(e.collectedPatientFunds.valueMinor).toBeNull();
    expect(e.estimatedContributionMargin.valueMinor).toBeNull();
    expect(e.medicalPartnerLiabilities.valueMinor).toBe(250_000);
    expect(e.unrecognizedPartnerLiabilities.valueMinor).toBe(50_000);
  });
  it('derives collected revenue only from posted ledger facts and rejects client-style over-settlement', () => {
    const contract = { contractRef: 'ctr-1', platformFeeMinor: 25_000 };
    const ok = authoritativeEconomics(q, { contract, ledger: [{ entryId: 'e1', caseRef: 'c1', kind: 'PLATFORM_FEE_SETTLED', amountMinor: 20_000, currency: 'USD', posted: true }] });
    expect(ok.collectedPlatformRevenue).toMatchObject({ valueMinor: 20_000, provenance: 'LEDGER_POSTED' });
    expect(() => authoritativeEconomics(q, { contract, ledger: [{ entryId: 'e2', caseRef: 'c1', kind: 'PLATFORM_FEE_SETTLED', amountMinor: 30_000, currency: 'USD', posted: true }] })).toThrow(expect.objectContaining({ code: 'FINANCE_SETTLED_GT_AUTHORIZED' }));
  });
});
