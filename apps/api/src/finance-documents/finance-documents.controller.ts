import { Controller, Get, Header, Param, Query, Req, Res, StreamableFile } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { badRequest } from '../common/errors';
import { CommissionPartnerStatementService, commissionRolesFor, type PartnerStatementReq } from '../commissions/commissions-public';
import type { DocLang } from './finance-documents';
import { FinanceDocumentsService } from './finance-documents.service';

const PDF = { description: 'PDF (English, then Arabic right-to-left; or one language with ?lang=)', schema: { type: 'string', format: 'binary' } } as const;
const LANG = { name: 'lang', required: false, enum: ['en', 'ar'] } as const;
type Res = { setHeader(k: string, v: string): void };
function lang(v?: string): DocLang | undefined {
  if (v === undefined || v === '') return undefined;
  if (v === 'en' || v === 'ar') return v;
  throw badRequest('INVALID_LANG', 'lang must be en or ar');
}
function send(res: Res, r: { filename: string; pdf: Buffer }) { res.setHeader('content-disposition', `attachment; filename="${r.filename}"`); return new StreamableFile(r.pdf); }

/** G22 (Kiorly Pay WS3): bilingual Kiorex financial documents. Patient: own receipts. Finance: any commission invoice. Partner (signed Kiorly request): its own organisation's invoices. */
@ApiTags('finance-documents')
@Controller()
export class FinanceDocumentsController {
  constructor(private readonly docs: FinanceDocumentsService, private readonly partner: CommissionPartnerStatementService) {}

  @Get('pay/intents/:id/receipt.pdf') @Header('content-type', 'application/pdf') @ApiQuery(LANG) @ApiOkResponse(PDF)
  @ApiOperation({ summary: 'Own payment receipt (paid, partly refunded or refunded payments), English and Arabic' })
  async receipt(@CurrentUser() u: AuthUser, @Param('id') id: string, @Res({ passthrough: true }) res: Res, @Query('lang') l?: string) {
    return send(res, await this.docs.paymentReceipt(id, u.sub, lang(l)));
  }

  @Roles(...commissionRolesFor('export')) @Get('admin/commissions/runs/:id/invoice.pdf') @Header('content-type', 'application/pdf') @ApiQuery(LANG) @ApiOkResponse(PDF)
  @ApiOperation({ summary: 'Commission invoice of one run, English and Arabic (audited)' })
  async opsInvoice(@CurrentUser() u: AuthUser, @Param('id') id: string, @Res({ passthrough: true }) res: Res, @Query('lang') l?: string) {
    return send(res, await this.docs.commissionInvoice(id, { kind: 'OPS', id: u.sub }, { lang: lang(l) }));
  }

  @Public() @Get('partner/commissions/invoices/:runId') @Header('content-type', 'application/pdf') @ApiQuery(LANG) @ApiOkResponse(PDF)
  @ApiOperation({ summary: 'Commission invoice of the signed partner\'s own organisation (same Kiorly request signature as the partner settlement statement; another organisation\'s run is 404)' })
  async partnerInvoice(@Req() req: PartnerStatementReq, @Param('runId') runId: string, @Res({ passthrough: true }) res: Res, @Query('lang') l?: string) {
    const a = await this.partner.authenticate(req);
    return send(res, await this.docs.commissionInvoice(runId, { kind: 'PARTNER', id: `${a.product}:${a.orgRef}` }, { orgRef: a.orgRef, lang: lang(l) }));
  }
}
