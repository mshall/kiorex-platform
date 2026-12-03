import {
  commissionInvoicePdf, commissionInvoiceSection, commissionInvoiceTotals, DEFAULT_ISSUER, formatMinor, invoiceIssuerFor, MAX_INVOICE_LINES, paymentReceiptPdf, paymentReceiptSection, percentOfBps, receiptTotals, taxOf,
  type CommissionInvoiceData, type PaymentReceiptData,
} from './finance-documents';
import { FinanceDocumentsService } from './finance-documents.service';

const receipt = (o: Partial<PaymentReceiptData> = {}): PaymentReceiptData => ({
  paymentId: 'pay_t1', status: 'CAPTURED', purpose: 'DEPOSIT', currency: 'EGP', cardMinor: 15_000, creditMinor: 2_000, sponsoredMinor: 3_000, corporateMinor: 0, refundedMinor: 0,
  paidAt: new Date('2026-12-01T10:00:00Z'), issuedAt: new Date('2026-12-03T10:00:00Z'), bookingRef: 'bk_1', cardBrand: 'VISA', cardLast4: '4242', ...o,
});
const invoice = (o: Partial<CommissionInvoiceData> = {}): CommissionInvoiceData => ({
  invoiceNo: 'KXC-20261201-ABC123', runId: 'crn_1', orgRef: 'org_abc123', periodKey: '2026-12-01', currency: 'EGP', issuedAt: new Date('2026-12-02T00:00:00Z'), dueAt: new Date('2026-12-16T00:00:00Z'),
  claimsCount: 2, claimsMinor: 10_000, collectedMinor: 0, deductedMinor: 4_000, invoicedMinor: 6_000, paidMinor: 1_000,
  lines: [{ date: new Date('2026-11-20T00:00:00Z'), reference: 'apt_1', amountMinor: 5_000 }, { date: null, reference: 'apt_2', amountMinor: 5_000 }],
  tax: null, issuer: { nameEn: 'Kiorex', nameAr: 'كيوريكس' }, ...o,
});
const texts = (rows: { kind: string }[]) => rows.flatMap((r: any) => [r.text, r.label, r.value, ...(r.cells ?? [])].filter(Boolean)).join('\n');
describe('money formatting (ISO 4217 exponent, integers only)', () => {
  it('formats 2-, 3- and 0-decimal currencies exactly', () => {
    expect(formatMinor(123_456, 'EGP')).toBe('1234.56');
    expect(formatMinor(5, 'EGP')).toBe('0.05');
    expect(formatMinor(-1_005, 'SAR')).toBe('-10.05');
    expect(formatMinor(1_234_567, 'KWD')).toBe('1234.567');
    expect(formatMinor(1_500, 'JPY')).toBe('1500');
  });
  it('refuses a non-integer amount instead of rounding a float', () => { expect(() => formatMinor(10.5, 'EGP')).toThrow(); });
  it('tax is integer, half-up, deterministic', () => {
    expect(taxOf(10_000, 1_400)).toBe(1_400);
    expect(taxOf(333, 1_400)).toBe(47); // 46.62 -> 47
    expect(taxOf(25, 2_000)).toBe(5);
    expect(taxOf(-333, 1_400)).toBe(-47);
    expect(() => taxOf(100, 10_001)).toThrow();
    expect(percentOfBps(1_400)).toBe('14%');
    expect(percentOfBps(1_250)).toBe('12.5%');
    expect(percentOfBps(5)).toBe('0.05%');
  });
});

describe('payment receipt', () => {
  it('totals: gross includes benefits, net paid is card + credit - refunds', () => {
    expect(receiptTotals(receipt())).toEqual({ grossMinor: 20_000, paidMinor: 17_000, netPaidMinor: 17_000 });
    expect(receiptTotals(receipt({ status: 'PARTIALLY_REFUNDED', refundedMinor: 5_000 })).netPaidMinor).toBe(12_000);
    expect(receiptTotals(receipt({ status: 'REFUNDED', refundedMinor: 99_000 })).netPaidMinor).toBe(0);
    expect(() => receiptTotals(receipt({ cardMinor: -1 }))).toThrow();
  });
  it('English section is left-to-right with English labels', () => {
    const s = paymentReceiptSection(receipt(), 'en');
    expect(s.direction).toBe('ltr');
    const t = texts(s.rows);
    expect(t).toContain('Payment receipt'); expect(t).toContain('pay_t1'); expect(t).toContain('170.00 EGP'); expect(t).toContain('VISA **** 4242'); expect(t).toContain('Booking deposit');
    expect(t).not.toContain('Refunded');
  });
  it('Arabic section is right-to-left with Arabic labels and the same figures', () => {
    const s = paymentReceiptSection(receipt({ status: 'PARTIALLY_REFUNDED', refundedMinor: 5_000 }), 'ar');
    expect(s.direction).toBe('rtl');
    const t = texts(s.rows);
    expect(t).toContain('إيصال دفع'); expect(t).toContain('مسترد جزئياً'); expect(t).toContain('-50.00 EGP'); expect(t).toContain('120.00 EGP'); expect(t).toContain('عربون حجز');
  });
  it('never prints a full card number or clinical content', () => {
    const t = texts(paymentReceiptSection(receipt(), 'en').rows) + texts(paymentReceiptSection(receipt(), 'ar').rows);
    expect(t).not.toMatch(/\d{12,}/);
    expect(t).not.toMatch(/diagnos|prescri|تشخيص|وصفة/i);
  });
  it('renders a PDF with two pages and the embedded Arabic font', () => {
    const pdf = paymentReceiptPdf(receipt());
    const s = pdf.toString('latin1');
    expect(s.startsWith('%PDF-')).toBe(true);
    expect(s).toMatch(/\/Type\s*\/Pages[\s\S]*?\/Count 2/);
    expect(s).toContain('NotoNaskhArabic');
    expect(s).toContain('/FontFile2');
    expect(pdf.length).toBeGreaterThan(5_000); // the subset Arabic font is embedded, not referenced
  });
  it('one language on request', () => {
    expect(paymentReceiptPdf(receipt(), 'ar').toString('latin1')).toMatch(/\/Count 1/);
  });
});

describe('commission invoice', () => {
  it('without a configured tax: no tax added, the document says not configured', () => {
    expect(commissionInvoiceTotals(invoice())).toEqual({ taxMinor: 0, totalMinor: 6_000, openMinor: 5_000 });
    const en = texts(commissionInvoiceSection(invoice(), 'en').rows);
    expect(en).toContain('Commission invoice'); expect(en).toContain('KXC-20261201-ABC123'); expect(en).toContain('Not configured'); expect(en).toContain('2026-12-16'); expect(en).toContain('50.00 EGP');
    expect(texts(commissionInvoiceSection(invoice(), 'ar').rows)).toContain('غير مُعدّة');
  });
  it('with a configured tax: tax on the invoiced amount, label and registration in each language', () => {
    const d = invoice({ tax: { rateBps: 1_400, labelEn: 'VAT', labelAr: 'ضريبة القيمة المضافة' }, issuer: { nameEn: 'Kiorex Test LLC', nameAr: 'كيوريكس تجربة', registrationNo: 'REG-TEST-1' } });
    expect(commissionInvoiceTotals(d)).toEqual({ taxMinor: 840, totalMinor: 6_840, openMinor: 5_840 });
    const en = texts(commissionInvoiceSection(d, 'en').rows); const ar = texts(commissionInvoiceSection(d, 'ar').rows);
    expect(en).toContain('VAT (14%)'); expect(en).toContain('8.40 EGP'); expect(en).toContain('REG-TEST-1');
    expect(ar).toContain('ضريبة القيمة المضافة (14%)'); expect(ar).toContain('كيوريكس تجربة'); expect(ar).toContain('REG-TEST-1'); expect(en).toContain('Kiorex Test LLC'); expect(commissionInvoiceSection(d, 'ar').direction).toBe('rtl');
  });
  it('open balance never goes below zero (overpaid)', () => { expect(commissionInvoiceTotals(invoice({ paidMinor: 9_000 })).openMinor).toBe(0); });
  it('caps the printed lines and points to the CSV export for the rest', () => {
    const lines = Array.from({ length: MAX_INVOICE_LINES + 7 }, (_, i) => ({ date: null, reference: `apt_${i}`, amountMinor: 100 }));
    const t = texts(commissionInvoiceSection(invoice({ lines }), 'en').rows);
    expect(t).toContain(`apt_${MAX_INVOICE_LINES - 1}`); expect(t).not.toContain(`apt_${MAX_INVOICE_LINES}\n`); expect(t).toContain('+7 more lines');
  });
  it('3-decimal currency keeps its precision', () => {
    expect(texts(commissionInvoiceSection(invoice({ currency: 'KWD', invoicedMinor: 1_234, paidMinor: 0 }), 'en').rows)).toContain('1.234 KWD');
  });
  it('renders the bilingual PDF', () => {
    const s = commissionInvoicePdf(invoice()).toString('latin1');
    expect(s).toMatch(/\/Count 2/); expect(s).toContain('/FontFile2');
  });
});

describe('invoice issuer from the control plane (WS2 legal entities)', () => {
  const le = { id: 'le_eg', name: 'Kiorex Test LLC', nameAr: 'كيوريكس تجربة', country: 'EG', taxRegistrationRef: 'REG-TEST-1', commissionInvoiceTax: { rateBps: 1_400, labelEn: 'VAT', labelAr: 'ضريبة القيمة المضافة' } };
  const doc = (o: { le?: object; cp?: object } = {}) => ({ legalEntities: [{ ...le, ...o.le }], countryProfiles: [{ country: 'EG', platformLegalEntityId: 'le_eg', ...o.cp }] }) as any;
  it('market profile -> platform legal entity -> issuer, registration and tax', () => {
    expect(invoiceIssuerFor(doc(), 'eg')).toEqual({ issuer: { nameEn: 'Kiorex Test LLC', nameAr: 'كيوريكس تجربة', legalEntityId: 'le_eg', registrationNo: 'REG-TEST-1' }, tax: { rateBps: 1_400, labelEn: 'VAT', labelAr: 'ضريبة القيمة المضافة' } });
  });
  it('no document, no profile for the market, or no named entity: plain Kiorex, no tax line', () => {
    expect(invoiceIssuerFor(null, 'EG')).toEqual({ issuer: DEFAULT_ISSUER, tax: null });
    expect(invoiceIssuerFor(doc(), 'SA')).toEqual({ issuer: DEFAULT_ISSUER, tax: null });
    expect(invoiceIssuerFor(doc({ cp: { platformLegalEntityId: undefined } }), 'EG')).toEqual({ issuer: DEFAULT_ISSUER, tax: null });
    expect(invoiceIssuerFor(doc({ cp: { platformLegalEntityId: 'le_missing' } }), 'EG')).toEqual({ issuer: DEFAULT_ISSUER, tax: null });
  });
  it('an entity of another country is never used as issuer', () => {
    expect(invoiceIssuerFor(doc({ le: { country: 'AE' } }), 'EG')).toEqual({ issuer: DEFAULT_ISSUER, tax: null });
  });
  it('tax null or malformed = not configured; the entity still issues', () => {
    const r = invoiceIssuerFor(doc({ le: { commissionInvoiceTax: null } }), 'EG');
    expect(r.tax).toBeNull(); expect(r.issuer.legalEntityId).toBe('le_eg');
    expect(invoiceIssuerFor(doc({ le: { commissionInvoiceTax: { rateBps: 14.5, labelEn: 'VAT', labelAr: 'ض' } } }), 'EG').tax).toBeNull();
    expect(invoiceIssuerFor(doc({ le: { commissionInvoiceTax: { rateBps: 1_400, labelEn: 'VAT', labelAr: '' } } }), 'EG').tax).toBeNull();
  });
  it('no Arabic name falls back to the legal name', () => {
    expect(invoiceIssuerFor(doc({ le: { nameAr: undefined } }), 'EG').issuer.nameAr).toBe('Kiorex Test LLC');
  });
});

describe('FinanceDocumentsService (access and audit)', () => {
  const pay = { id: 'pay_t1', sub: 'pat_1', status: 'CAPTURED', purpose: 'DEPOSIT', currency: 'EGP', amountMinor: 15_000, rewardMinor: 0, sponsoredMinor: 0, corporateMinor: 0, refundedMinor: 0, capturedAt: new Date(), bookingId: 'bk_1', orderRef: null, cardBrand: null, cardLast4: null };
  const run = { id: 'crn_1', orgRef: 'org_a', market: 'EG', periodKey: '2026-12-01', currency: 'EGP', invoiceNo: 'KXC-1', invoiceDueAt: new Date(), status: 'INVOICE_OPEN', claimsCount: 1, claimsMinor: 1_000, collectedMinor: 0, deductedMinor: 0, invoicedMinor: 1_000, paidMinor: 0 };
  function make(over: { pay?: object | null; run?: object | null; cp?: object } = {}) {
    const audit: any[] = [];
    const prisma: any = {
      paymentIntent: { findUnique: async () => ('pay' in over ? over.pay : pay) },
      commissionRun: { findUnique: async () => ('run' in over ? over.run : run) },
      commissionClaim: { findMany: async () => [{ appointmentId: 'apt_1', attendedAt: new Date(), confirmedAt: null, amountMinor: 1_000 }] },
      commissionAttempt: { findFirst: async () => ({ executedAt: new Date(), createdAt: new Date() }) },
      auditLog: { create: async (a: any) => { audit.push(a.data); return a.data; } },
    };
    const controlPlane: any = { inForce: async () => ({ doc: 'cp' in over ? over.cp : { legalEntities: [], countryProfiles: [] } }) };
    return { svc: new FinanceDocumentsService(prisma, controlPlane), audit };
  }
  it('a patient gets their own receipt, audited', async () => {
    const { svc, audit } = make();
    const r = await svc.paymentReceipt('pay_t1', 'pat_1');
    expect(r.filename).toBe('kiorex-receipt-pay_t1.pdf'); expect(r.pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(audit).toEqual([expect.objectContaining({ actor: 'patient:pat_1', action: 'finance.document.receipt', resourceId: 'pay_t1' })]);
  });
  it("another patient's payment is 404, not 403 (no existence leak), and nothing is audited as served", async () => {
    const { svc, audit } = make();
    await expect(svc.paymentReceipt('pay_t1', 'pat_2')).rejects.toMatchObject({ code: 'PAYMENT_NOT_FOUND' });
    expect(audit).toEqual([]);
  });
  it('a payment with no owner is never served', async () => {
    await expect(make({ pay: { ...pay, sub: null } }).svc.paymentReceipt('pay_t1', '')).rejects.toMatchObject({ code: 'PAYMENT_NOT_FOUND' });
  });
  it('an unpaid payment has no receipt (409)', async () => {
    await expect(make({ pay: { ...pay, status: 'CREATED' } }).svc.paymentReceipt('pay_t1', 'pat_1')).rejects.toMatchObject({ code: 'RECEIPT_NOT_AVAILABLE' });
    await expect(make({ pay: { ...pay, status: 'FAILED' } }).svc.paymentReceipt('pay_t1', 'pat_1')).rejects.toMatchObject({ code: 'RECEIPT_NOT_AVAILABLE' });
  });
  it('finance gets any invoice; a partner only its own organisation (other org = 404)', async () => {
    const { svc, audit } = make();
    expect((await svc.commissionInvoice('crn_1', { kind: 'OPS', id: 'u1' })).filename).toBe('kiorex-commission-invoice-KXC-1.pdf');
    expect((await svc.commissionInvoice('crn_1', { kind: 'PARTNER', id: 'CLINIC:org_a' }, { orgRef: 'org_a' })).pdf.length).toBeGreaterThan(1000);
    await expect(svc.commissionInvoice('crn_1', { kind: 'PARTNER', id: 'CLINIC:org_b' }, { orgRef: 'org_b' })).rejects.toMatchObject({ code: 'COMMISSION_RUN_NOT_FOUND' });
    expect(audit.map((a) => a.actor)).toEqual(['ops:u1', 'partner:CLINIC:org_a']);
  });
  it('the configured issuer and tax reach the invoice and the audit record', async () => {
    const cp = { legalEntities: [{ id: 'le_eg', name: 'Kiorex Test LLC', country: 'EG', commissionInvoiceTax: { rateBps: 1_400, labelEn: 'VAT', labelAr: 'ض' } }], countryProfiles: [{ country: 'EG', platformLegalEntityId: 'le_eg' }] };
    const { svc, audit } = make({ cp });
    await svc.commissionInvoice('crn_1', { kind: 'OPS', id: 'u1' });
    expect(audit[0].metadata).toMatchObject({ issuer: 'le_eg', taxBps: 1_400 });
    const { svc: plain, audit: a2 } = make();
    await plain.commissionInvoice('crn_1', { kind: 'OPS', id: 'u1' });
    expect(a2[0].metadata).toMatchObject({ issuer: 'DEFAULT', taxBps: null });
  });
  it('a run with no issued invoice is 409', async () => {
    await expect(make({ run: { ...run, invoiceNo: null, invoicedMinor: 0, status: 'COLLECTED' } }).svc.commissionInvoice('crn_1', { kind: 'OPS', id: 'u1' })).rejects.toMatchObject({ code: 'INVOICE_NOT_ISSUED' });
  });
});
