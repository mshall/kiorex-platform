import { Injectable } from '@nestjs/common';
import { conflict, notFound } from '../common/errors';
import { PayControlPlaneService } from '../pay/pay-public';
import { PrismaService } from '../prisma/prisma.service';
import { commissionInvoicePdf, invoiceIssuerFor, paymentReceiptPdf, RECEIPT_STATUSES, type CommissionInvoiceData, type DocLang, type PaymentReceiptData } from './finance-documents';

export type DocActor = { kind: 'PATIENT' | 'OPS' | 'PARTNER'; id: string };

/**
 * G22: reads existing records and renders them as bilingual documents. Read-only over data that already exists, so no feature flag
 * (FlagsService: "never used for reads of existing data"); every download is written to the audit log. No tax line until finance
 * configures one on the market's platform legal entity (WS2 control plane `countryProfiles[].platformLegalEntityId`); otherwise the invoice says "not configured"
 * and is issued as plain "Kiorex". The control plane serves its last-known-good version; if even that fails the download fails rather than print a wrong issuer.
 */
@Injectable()
export class FinanceDocumentsService {
  constructor(private readonly prisma: PrismaService, private readonly controlPlane: PayControlPlaneService) {}

  /** The patient's own receipt. Another patient's payment, or one that was never paid, is 404 / 409 (no existence leak across patients). */
  async paymentReceipt(paymentId: string, patientSub: string, lang?: DocLang): Promise<{ filename: string; pdf: Buffer }> {
    const p = await this.prisma.paymentIntent.findUnique({ where: { id: paymentId } });
    if (!p || !p.sub || p.sub !== patientSub) throw notFound('PAYMENT_NOT_FOUND', 'Payment not found');
    if (!(RECEIPT_STATUSES as readonly string[]).includes(p.status)) throw conflict('RECEIPT_NOT_AVAILABLE', 'A receipt exists only for a paid payment', { status: p.status });
    const data: PaymentReceiptData = {
      paymentId: p.id, status: p.status, purpose: p.purpose, currency: p.currency,
      cardMinor: p.amountMinor, creditMinor: p.rewardMinor, sponsoredMinor: p.sponsoredMinor, corporateMinor: p.corporateMinor, refundedMinor: p.refundedMinor,
      paidAt: p.capturedAt, issuedAt: new Date(), bookingRef: p.bookingId, orderRef: p.orderRef, cardBrand: p.cardBrand, cardLast4: p.cardLast4,
    };
    const pdf = paymentReceiptPdf(data, lang);
    await this.audit({ kind: 'PATIENT', id: patientSub }, 'finance.document.receipt', 'PaymentIntent', p.id, { lang: lang ?? 'en+ar' });
    return { filename: `kiorex-receipt-${p.id}.pdf`, pdf };
  }

  /** Commission invoice of one run. `orgRef` set = a partner reading its own organisation's invoice (another organisation's run is 404). */
  async commissionInvoice(runId: string, actor: DocActor, opts: { orgRef?: string; lang?: DocLang } = {}): Promise<{ filename: string; pdf: Buffer }> {
    const run = await this.prisma.commissionRun.findUnique({ where: { id: runId } });
    if (!run || (opts.orgRef !== undefined && run.orgRef !== opts.orgRef)) throw notFound('COMMISSION_RUN_NOT_FOUND', 'Commission run not found');
    if (!run.invoiceNo || run.invoicedMinor <= 0) throw conflict('INVOICE_NOT_ISSUED', 'No invoice was issued for this run', { status: run.status });
    const [claims, issue] = await Promise.all([
      this.prisma.commissionClaim.findMany({ where: { runId: run.id }, orderBy: [{ attendedAt: 'asc' }, { id: 'asc' }], select: { appointmentId: true, attendedAt: true, confirmedAt: true, amountMinor: true } }),
      this.prisma.commissionAttempt.findFirst({ where: { runId: run.id, kind: 'INVOICE', status: 'SUCCEEDED' }, orderBy: { createdAt: 'asc' }, select: { executedAt: true, createdAt: true } }),
    ]);
    const { doc } = await this.controlPlane.inForce();
    const { issuer, tax } = invoiceIssuerFor(doc, run.market);
    const data: CommissionInvoiceData = {
      invoiceNo: run.invoiceNo, runId: run.id, orgRef: run.orgRef, periodKey: run.periodKey, currency: run.currency,
      issuedAt: issue?.executedAt ?? issue?.createdAt ?? null, dueAt: run.invoiceDueAt,
      claimsCount: run.claimsCount, claimsMinor: run.claimsMinor, collectedMinor: run.collectedMinor, deductedMinor: run.deductedMinor, invoicedMinor: run.invoicedMinor, paidMinor: run.paidMinor,
      lines: claims.map((c) => ({ date: c.attendedAt ?? c.confirmedAt, reference: c.appointmentId, amountMinor: c.amountMinor })),
      tax,
      issuer,
    };
    const pdf = commissionInvoicePdf(data, opts.lang);
    await this.audit(actor, 'finance.document.commission_invoice', 'CommissionRun', run.id, { invoiceNo: run.invoiceNo, org: run.orgRef, lang: opts.lang ?? 'en+ar', issuer: issuer.legalEntityId ?? 'DEFAULT', taxBps: tax?.rateBps ?? null });
    return { filename: `kiorex-commission-invoice-${run.invoiceNo}.pdf`, pdf };
  }

  private async audit(actor: DocActor, action: string, resource: string, resourceId: string, metadata: Record<string, unknown>) {
    await this.prisma.auditLog.create({ data: { actor: `${actor.kind.toLowerCase()}:${actor.id}`, action, resource, resourceId, metadata: metadata as object } });
  }
}
