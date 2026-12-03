import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { Public } from '../../common/auth';
import { ApiError, badRequest } from '../../common/errors';
import { ProductKeyGuard } from '../../control-plane/control-plane-public';
import { PayService } from '../pay.service';
import { PayControlPlaneService } from './pay-control-plane.service';
import { PayOrchestratorService } from './pay-orchestrator.service';
import { CURRENCY_DIGITS, METHOD_FAMILIES, type MethodFamily } from './types';

const OBJ = { schema: { type: 'object', additionalProperties: true } } as const;
const ID = /^[A-Za-z0-9_.:-]{1,120}$/;
class PayMerchantRef { @IsOptional() @IsString() @Matches(/^[a-z][a-z0-9-]{1,40}$/) product?: string; @IsString() @Matches(ID) orgId!: string; @IsOptional() @IsString() @Matches(ID) merchantId?: string; @IsOptional() @IsString() @Matches(ID) branchId?: string }
class PaySubject { @IsString() @Matches(/^[A-Za-z_]{2,40}$/) type!: string; @IsString() @Matches(ID) id!: string }
class PayAmount { @IsInt() @Min(1) @Max(2_147_483_647) amountMinor!: number; @IsString() @Matches(/^[A-Z]{3}$/) currency!: string }
class PayCreateIntentBody {
  @ValidateNested() @Type(() => PayMerchantRef) merchantRef!: PayMerchantRef;
  @ValidateNested() @Type(() => PaySubject) subject!: PaySubject;
  @ValidateNested() @Type(() => PayAmount) amount!: PayAmount;
  @IsOptional() @IsIn(['AUTO', 'MANUAL']) captureMode?: 'AUTO' | 'MANUAL';
  @IsOptional() @IsIn(METHOD_FAMILIES) method?: MethodFamily;
  @IsOptional() @IsString() @Matches(/^[A-Z]{2}$/) country?: string;
  @IsOptional() @IsIn(['web', 'ios', 'android', 'pos']) channel?: 'web' | 'ios' | 'android' | 'pos';
  @IsOptional() @IsString() @MaxLength(500) returnUrl?: string;
  @IsOptional() @IsObject() metadata?: Record<string, string>;
}
class PayConfirmBody { @IsString() @Matches(ID) orgId!: string; @IsIn(METHOD_FAMILIES) method!: MethodFamily; @IsOptional() @IsIn(['web', 'ios', 'android', 'pos']) channel?: 'web' | 'ios' | 'android' | 'pos'; @IsOptional() @IsString() @Matches(/^[A-Z]{2}$/) country?: string }
class PayOrgBody { @IsString() @Matches(ID) orgId!: string; @IsOptional() @IsInt() @Min(1) amountMinor?: number }
class PayRefundBody { @IsString() @Matches(ID) orgId!: string; @IsOptional() @IsInt() @Min(1) @Max(2_147_483_647) amountMinor?: number; @IsString() @MinLength(3) @MaxLength(200) reason!: string }

class PayTokenChargeBody { @IsString() @Matches(ID) orgId!: string; @IsString() @Matches(ID) ownerRef!: string; @ValidateNested() @Type(() => PayAmount) amount!: PayAmount; @IsIn(['CIT', 'MIT']) initiator!: 'CIT' | 'MIT'; @ValidateNested() @Type(() => PaySubject) subject!: PaySubject }
class PayTokenRevokeBody { @IsString() @Matches(ID) orgId!: string; @IsString() @Matches(ID) ownerRef!: string }
const KEY = /^[A-Za-z0-9_.:-]{8,120}$/;
function idemKey(h: string | undefined): string { if (!h || !KEY.test(h)) throw badRequest('IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header (8-120 characters) is required on every POST'); return h; }

/**
 * Unified product payment API (WS2, mandate section 32; shape agreed with WS1 on 3 Dec 2026, OpenAPI in kiorex-contracts `kiorly-pay.v1`). Signed with the product-key HMAC
 * (X-Kiorex-Product-Key, signControlPlaneRequest). Products never name a provider: they send a merchant reference, an amount and a method family; Kiorly Pay routes.
 * A product sees only payments it created for the organisation it names. Flag KX_PAY_ORCHESTRATION (default off): every route answers 404 FEATURE_DISABLED while it is off.
 */
@ApiTags('kiorly-pay')
@Public() @UseGuards(ProductKeyGuard)
@Controller('kiorly-pay/v1')
export class PayProductApiController {
  constructor(private readonly orch: PayOrchestratorService, private readonly cp: PayControlPlaneService, private readonly pay: PayService) {}

  private present(p: Awaited<ReturnType<PayOrchestratorService['get']>> | Parameters<typeof PayOrchestratorService.stateOf>[0] & Record<string, any>) {
    const x = p as Record<string, any>;
    return {
      id: x.id, status: PayOrchestratorService.stateOf(x as never), amount: { amountMinor: x.amountMinor, currency: x.currency }, refundedMinor: x.refundedMinor,
      captureMode: x.captureMode, method: x.method, nextAction: PayOrchestratorService.nextAction(x as never), subject: x.productRef, createdAt: x.createdAt,
      ...(Array.isArray(x.attempts) ? { attempts: x.attempts.map((a: any) => ({ seq: a.seq, operation: a.operation, state: a.state, failureClass: a.failureClass })) } : {}),
    };
  }
  private on() { if (process.env.KX_PAY_ORCHESTRATION !== 'true') throw new ApiError(404, 'FEATURE_DISABLED', 'Kiorly Pay orchestration is not enabled'); }

  @ApiOkResponse(OBJ)
  @Get('methods') @ApiOperation({ summary: 'Method families available for a payment context (capability registry: every eligibility layer holds); no provider names unless branding is required' })
  async methods(@Req() req: { product: string }, @Query('orgId') orgId: string, @Query('country') country: string, @Query('currency') currency: string, @Query('amountMinor') amount: string, @Query('merchantId') merchantId?: string) {
    this.on();
    if (!orgId || !/^[A-Z]{2}$/.test(country ?? '') || !(currency in CURRENCY_DIGITS) || !/^\d{1,10}$/.test(amount ?? '')) throw badRequest('INVALID_QUERY', 'orgId, country, currency and amountMinor are required');
    const { doc } = await this.cp.inForce();
    const m = merchantId ? doc.merchants.find((x) => x.id === merchantId) : doc.merchants.find((x) => x.tenantRef === orgId && x.product === req.product);
    if (!m || m.tenantRef !== orgId || m.product !== req.product || m.status !== 'ACTIVE') return { methods: [] };
    const env = process.env.KX_PAY_ENVIRONMENT === 'LIVE' || process.env.KX_PAY_ENVIRONMENT === 'SANDBOX' ? process.env.KX_PAY_ENVIRONMENT : 'SIMULATED';
    const methods = await this.cp.methods({ product: req.product, tenantRef: orgId, merchantId: m.id, country, currency, amountMinor: Number(amount), environment: env as never, bucketKey: 'methods' }, new Set(m.accounts.filter((a) => a.status === 'ACTIVE').map((a) => a.providerAccountId)));
    return { methods };
  }

  @ApiOkResponse(OBJ)
  @Post('payment-intents') @HttpCode(201) @ApiOperation({ summary: 'Create a payment intent (idempotent on Idempotency-Key); with `method` it is confirmed at once' })
  async create(@Req() req: { product: string }, @Headers('idempotency-key') key: string | undefined, @Body() b: PayCreateIntentBody) {
    this.on();
    if (b.merchantRef.product && b.merchantRef.product !== req.product) throw new ApiError(403, 'MERCHANT_SCOPE', 'merchantRef.product must be the product that signed the request');
    const p = await this.orch.create({ product: req.product, tenantRef: b.merchantRef.orgId, merchantId: b.merchantRef.merchantId, subject: b.subject, amountMinor: b.amount.amountMinor, currency: b.amount.currency, country: b.country, captureMode: b.captureMode, method: b.method, returnUrl: b.returnUrl, channel: b.channel, idempotencyKey: idemKey(key), requestHash: PayOrchestratorService.requestHash(b) });
    return this.present(await this.orch.get(p.id, { tenantRef: b.merchantRef.orgId, product: req.product }));
  }

  @ApiOkResponse(OBJ)
  @Get('payment-intents/:id') async get(@Req() req: { product: string }, @Param('id') id: string, @Query('orgId') orgId: string) { this.on(); return this.present(await this.orch.get(id, { tenantRef: orgId, product: req.product })); }

  @ApiOkResponse(OBJ)
  @Post('payment-intents/:id/confirm') @HttpCode(200)
  async confirm(@Req() req: { product: string }, @Headers('idempotency-key') key: string | undefined, @Param('id') id: string, @Body() b: PayConfirmBody) {
    this.on(); idemKey(key);
    await this.orch.confirm(id, { method: b.method, channel: b.channel, country: b.country, tenantRef: b.orgId, product: req.product });
    return this.present(await this.orch.get(id, { tenantRef: b.orgId, product: req.product }));
  }

  @ApiOkResponse(OBJ)
  @Post('payment-intents/:id/capture') @HttpCode(200) @ApiOperation({ summary: 'Capture an authorised payment with its own provider account (G9: the booking confirmation calls this)' })
  async capture(@Req() req: { product: string }, @Headers('idempotency-key') key: string | undefined, @Param('id') id: string, @Body() b: PayOrgBody) {
    this.on(); idemKey(key);
    return this.present(await this.orch.capture(id, { tenantRef: b.orgId, product: req.product }, `product:${req.product}`, b.amountMinor));
  }

  @ApiOkResponse(OBJ)
  @Post('payment-intents/:id/cancel') @HttpCode(200)
  async cancel(@Req() req: { product: string }, @Headers('idempotency-key') key: string | undefined, @Param('id') id: string, @Body() b: PayOrgBody) {
    this.on(); idemKey(key);
    return this.present(await this.orch.cancel(id, { tenantRef: b.orgId, product: req.product }, `product:${req.product}`));
  }

  @ApiOkResponse(OBJ)
  @Post('payment-intents/:id/refunds') @HttpCode(201) @ApiOperation({ summary: 'Refund (full or partial, cumulative never above the captured amount); always with the original provider account; idempotent on Idempotency-Key' })
  async refund(@Req() req: { product: string }, @Headers('idempotency-key') key: string | undefined, @Param('id') id: string, @Body() b: PayRefundBody) {
    this.on();
    const p = await this.orch.get(id, { tenantRef: b.orgId, product: req.product });
    const r = await this.pay.refund(p.id, { reason: b.reason, amountMinor: b.amountMinor, idempotencyKey: `${req.product}:${b.orgId}:${idemKey(key)}` });
    return { id: r.id, paymentId: r.paymentId, amountMinor: r.amountMinor, status: r.status };
  }

  @ApiOkResponse(OBJ)
  @Get('refunds/:id') async getRefund(@Req() req: { product: string }, @Param('id') id: string, @Query('orgId') orgId: string) {
    this.on();
    const r = await this.pay.refundForProduct(id);
    if (!r || r.payment.purpose !== 'ORCHESTRATED' || r.payment.clinicId !== orgId || r.payment.product !== req.product) throw new ApiError(404, 'REFUND_NOT_FOUND', 'Unknown refund');
    return { id: r.id, paymentId: r.paymentId, amountMinor: r.amountMinor, status: r.status, settledAt: r.settledAt };
  }
  // ───────────── saved methods (G4) ─────────────
  @ApiOkResponse(OBJ) @Get('saved-methods') @ApiOperation({ summary: 'Saved methods of a payer or organisation (brand, last4, expiry; never a PAN or a provider token)' })
  async savedMethods(@Query('orgId') orgId: string, @Query('ownerRef') ownerRef: string) { this.on(); if (!orgId || !ownerRef) throw badRequest('INVALID_QUERY', 'orgId and ownerRef are required'); return { savedMethods: await this.orch.listTokens(ownerRef) }; }

  @ApiOkResponse(OBJ) @Post('saved-methods/:id/revoke') @HttpCode(200)
  async revoke(@Req() req: { product: string }, @Headers('idempotency-key') key: string | undefined, @Param('id') id: string, @Body() b: PayTokenRevokeBody) { this.on(); idemKey(key); return this.orch.revokeToken(id, b.ownerRef, `product:${req.product}`); }

  @ApiOkResponse(OBJ) @Post('saved-methods/:id/charges') @HttpCode(201) @ApiOperation({ summary: 'Charge a saved method (CIT, or MIT with recorded consent); the token stays with its provider account, never failed over' })
  async chargeToken(@Req() req: { product: string }, @Headers('idempotency-key') key: string | undefined, @Param('id') id: string, @Body() b: PayTokenChargeBody) {
    this.on();
    const p = await this.orch.chargeSavedMethod({ product: req.product, tenantRef: b.orgId, tokenId: id, ownerRef: b.ownerRef, amountMinor: b.amount.amountMinor, currency: b.amount.currency, initiator: b.initiator, idempotencyKey: idemKey(key), subject: b.subject });
    return this.present(await this.orch.get(p.id, { tenantRef: b.orgId, product: req.product }));
  }
}
