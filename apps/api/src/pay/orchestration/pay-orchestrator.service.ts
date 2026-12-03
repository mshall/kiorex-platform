import { createHash } from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { PaymentIntent } from '../../prisma/generated/client';
import { cfg } from '../../common/config';
import { ApiError, badRequest, conflict, notFound } from '../../common/errors';
import { newId } from '../../common/ids';
import { PrismaService } from '../../prisma/prisma.service';
import { OutboxService } from '../../outbox/outbox-public';
import { classifyFailure } from '../failure-class';
import type { PspAdapter } from '../psp';
import { PayService } from '../pay.service';
import { adapterFor } from './adapter-registry';
import './adapters/kashier'; // registers the Kashier adapter (WS2 step 9)
import { resolveSettings } from './control-plane';
import { intentStateOf } from './product-events';
import { signWebhook } from '@kiorex/contracts';
import { outboundFetch } from '../../common/outbound-http';
import { paySecretResolver } from '../pay-secrets';
import { PayControlPlaneService, type InForce } from './pay-control-plane.service';
import { route, type RouteDecision } from './routing';
import { lifecycleAllows, CURRENCY_DIGITS, type Merchant, type MethodFamily, type PayEnvironment, type PaymentContext, type ProviderOperation } from './types';

export const payOrchestrationOn = (env: NodeJS.ProcessEnv = process.env) => env.KX_PAY_ORCHESTRATION === 'true';
export const payEnvironment = (env: NodeJS.ProcessEnv = process.env): PayEnvironment => (env.KX_PAY_ENVIRONMENT === 'LIVE' || env.KX_PAY_ENVIRONMENT === 'SANDBOX' ? env.KX_PAY_ENVIRONMENT : 'SIMULATED');
/**
 * Mandate section 35: local and test never LIVE; production never SIMULATED or SANDBOX; pilot LIVE only with the explicit pilot switch. The deployment environment is SECRET_ENVIRONMENT
 * (test | pilot | prod, the same value the secret store pins) or, without it, NODE_ENV. Real provider calls additionally need the two-person INTEGRATION_MODES approval.
 */
export function payEnvironmentProblem(env: NodeJS.ProcessEnv = process.env): string | null {
  const mode = payEnvironment(env);
  const where = (env.SECRET_ENVIRONMENT ?? '').trim() || (env.NODE_ENV === 'production' ? 'prod' : 'local');
  if (where === 'prod' && mode !== 'LIVE') return `the production environment runs Kiorly Pay only in LIVE mode (KX_PAY_ENVIRONMENT=${mode})`;
  if (where === 'pilot' && mode === 'LIVE' && env.KX_PAY_PILOT_LIVE !== 'approved') return 'LIVE payments in the pilot need KX_PAY_PILOT_LIVE=approved (founder decision, recorded)';
  if (where !== 'prod' && where !== 'pilot' && mode === 'LIVE') return `LIVE payments are refused in the ${where} environment`;
  return null;
}
/** At most this many provider accounts are tried for one confirmation, and only after failures that prove nothing happened (failover-safe classes). */
export const MAX_ATTEMPTS_PER_CONFIRM = 3;

export interface CreatePaymentInput {
  product: string; tenantRef: string; merchantId?: string; subject: { type: string; id: string }; amountMinor: number; currency: string; country?: string;
  captureMode?: 'AUTO' | 'MANUAL'; method?: MethodFamily; returnUrl?: string; channel?: PaymentContext['channel']; idempotencyKey: string; requestHash: string;
}
export type IntentState = 'REQUIRES_METHOD' | 'REQUIRES_ACTION' | 'PROCESSING' | 'AUTHORIZED' | 'SUCCEEDED' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'CANCELED' | 'FAILED' | 'UNKNOWN';
export type NextAction = { type: 'redirect'; url: string } | { type: 'pending'; pollAfterMs: number } | { type: 'none' };

/**
 * Kiorly Pay orchestration core (WS2; mandate sections 9, 14, 15, 32). Flag KX_PAY_ORCHESTRATION (default off): with it off nothing here runs and the legacy PSP path is unchanged.
 *
 * One confirmation = route (hard constraints, then strategy; decision stored) -> attempt row written and COMMITTED -> provider call OUTSIDE any database transaction -> outcome recorded.
 * Failover to the next account happens only when the failure class proves the provider did nothing (breaker open, rate limited, refused before acting). A timeout, a reset connection,
 * a 5xx or an unreadable answer is UNKNOWN: the payment becomes UNKNOWN, no other provider is tried, and only the ORIGINAL provider (status inquiry), its verified webhook or
 * reconciliation resolves it. Captures, voids, refunds and inquiries always use the payment's own provider account, whatever routing says today.
 */
@Injectable()
export class PayOrchestratorService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('pay-orchestrator');
  private timer?: NodeJS.Timeout;
  constructor(private readonly prisma: PrismaService, private readonly pay: PayService, private readonly cp: PayControlPlaneService, private readonly outbox: OutboxService) {}

  onModuleInit() {
    this.pay.accountAdapters = { forPayment: (p, op) => this.adapterForPayment(p, op), forWebhook: (psp) => this.adapterForWebhook(psp) };
    this.outbox.register('kiorly_pay.product_event', (e) => this.deliverProductEvent(e.id, e.payload as { product: string; eventType: string; data: Record<string, unknown> }, (e.payload as { eventType: string }).eventType === 'PaymentRefundStatusChanged' ? 'PaymentRefund' : 'PaymentIntent', e.aggregateId));
    this.pay.onOrderCaptured('ORCHESTRATED', async (e) => { await this.prisma.auditLog.create({ data: { actor: 'system', action: 'pay.orchestrated_captured', resource: 'PaymentIntent', resourceId: e.paymentId, metadata: { amountMinor: e.amountMinor } } }); });
    if (cfg().jobsEnabled) { this.timer = setInterval(() => { if (payOrchestrationOn()) void this.resolveUnknown().catch(() => undefined); }, 60_000); this.timer.unref(); }
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /**
   * Signed delivery of a product event (contract envelope; signature = @kiorex/contracts signWebhook with the product's callback secret, resolved through the secret store).
   * No callback configured for the product: nothing is sent (the product reads GET payment-intents/{id}). A non-2xx answer throws, so the outbox retries with back-off.
   */
  private async deliverProductEvent(eventId: string, p: { product: string; eventType: string; data: Record<string, unknown> }, aggregateType: string, aggregateId: string) {
    const { doc } = await this.cp.inForce();
    const cb = (doc.productCallbacks ?? []).find((x) => x.product === p.product);
    if (!cb) return;
    const secret = (await paySecretResolver().resolve(cb.secretRef)).reveal();
    const raw = JSON.stringify({ eventId, type: p.eventType, aggregateType, aggregateId, occurredAt: String(p.data.occurredAt ?? new Date().toISOString()), data: p.data });
    const s = signWebhook({ secret, body: raw, eventType: p.eventType });
    const res = await outboundFetch(cb.url, { method: 'POST', headers: { ...s.headers, 'content-type': 'application/json', 'X-Kiorly-Event-Id': eventId }, body: raw, signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`product callback ${p.product} answered ${res.status}`);
  }

  // ───────────── adapters per account ─────────────

  private async adapterForPayment(p: { id: string; providerAccountId: string | null }, op: ProviderOperation, cp?: InForce): Promise<PspAdapter | null> {
    if (!p.providerAccountId) return null;
    const { doc } = cp ?? await this.cp.inForce();
    const acct = doc.providerAccounts.find((a) => a.id === p.providerAccountId);
    const prov = acct && doc.providers.find((x) => x.id === acct.providerId);
    if (!acct || !prov) throw conflict('PROVIDER_ACCOUNT_UNKNOWN', `The payment's provider account ${p.providerAccountId} is not in the configuration in force (history keeps it; restore it as RETIRED or DISABLED)`);
    if (!lifecycleAllows(acct.lifecycle, op)) throw conflict('PROVIDER_LIFECYCLE', `Provider account ${acct.id} is ${acct.lifecycle}: ${op} is not allowed`);
    const r = adapterFor(prov, acct);
    if ('problem' in r) throw conflict('ADAPTER_UNAVAILABLE', r.problem);
    return r.adapter;
  }
  private async adapterForWebhook(providerId: string): Promise<PspAdapter | null> {
    const { doc } = await this.cp.inForce();
    const prov = doc.providers.find((p) => p.id === providerId);
    const acct = prov && doc.providerAccounts.find((a) => a.providerId === prov.id && lifecycleAllows(a.lifecycle, 'WEBHOOK'));
    if (!prov || !acct) return null;
    const r = adapterFor(prov, acct);
    return 'adapter' in r ? r.adapter : null;
  }

  // ───────────── merchant resolution ─────────────

  private merchantOf(doc: InForce['doc'], i: { product: string; tenantRef: string; merchantId?: string }): Merchant {
    const m = i.merchantId ? doc.merchants.find((x) => x.id === i.merchantId) : doc.merchants.find((x) => x.tenantRef === i.tenantRef && x.product === i.product);
    if (!m) throw new ApiError(422, 'MERCHANT_NOT_CONFIGURED', 'No payment merchant is configured for this organisation and product');
    if (m.tenantRef !== i.tenantRef || m.product !== i.product) throw new ApiError(403, 'MERCHANT_SCOPE', 'The merchant does not belong to this organisation and product'); // tenant isolation
    if (m.status !== 'ACTIVE') throw new ApiError(422, 'MERCHANT_NOT_ACTIVE', `The merchant is ${m.status}`);
    return m;
  }

  // ───────────── intents ─────────────

  /** Idempotent on (Idempotency-Key): the same key and body returns the same payment; the same key with another body is refused. */
  async create(i: CreatePaymentInput): Promise<PaymentIntent> {
    if (!payOrchestrationOn()) throw new ApiError(404, 'FEATURE_DISABLED', 'Kiorly Pay orchestration is not enabled');
    if (!Number.isSafeInteger(i.amountMinor) || i.amountMinor <= 0) throw badRequest('INVALID_AMOUNT', 'amountMinor must be a positive whole number of minor units');
    if (!(i.currency in CURRENCY_DIGITS)) throw badRequest('UNSUPPORTED_CURRENCY', 'Unsupported ISO 4217 currency');
    const prior = await this.prisma.paymentIntent.findUnique({ where: { idempotencyKey: `${i.product}:${i.tenantRef}:${i.idempotencyKey}` } });
    if (prior) { if (prior.requestHash !== i.requestHash) throw conflict('IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was used for a different request'); return prior; }
    const cp = await this.cp.inForce();
    const m = this.merchantOf(cp.doc, i);
    const id = newId('pay');
    try {
      const p = await this.prisma.paymentIntent.create({ data: { id, clinicId: i.tenantRef, merchantId: m.id, operatingModel: m.operatingModel, product: i.product, productRef: `${i.subject.type}:${i.subject.id}`.slice(0, 200), amountMinor: i.amountMinor, currency: i.currency, psp: 'unrouted', purpose: 'ORCHESTRATED', orderRef: `${i.subject.type}:${i.subject.id}`.slice(0, 200), captureMode: i.captureMode ?? 'AUTO', method: i.method ?? null, configVersion: cp.version, idempotencyKey: `${i.product}:${i.tenantRef}:${i.idempotencyKey}`, requestHash: i.requestHash, status: 'CREATED' } });
      return i.method ? this.confirm(p.id, { method: i.method, channel: i.channel, country: i.country, tenantRef: i.tenantRef, product: i.product }) : p;
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') return this.create(i); // a concurrent request with the same key won the race: answer with its payment
      throw e;
    }
  }

  async get(id: string, scope: { tenantRef: string; product: string }) {
    const p = await this.prisma.paymentIntent.findUnique({ where: { id }, include: { attempts: { orderBy: { seq: 'asc' } }, refunds: true } });
    if (!p || p.purpose !== 'ORCHESTRATED' || p.clinicId !== scope.tenantRef || p.product !== scope.product) throw notFound('PAYMENT_NOT_FOUND', 'Unknown payment'); // never reveal another tenant's payment
    return p;
  }

  /** Route and call the provider. Safe to repeat: an intent that already has a live session, an in-flight or an unknown attempt is answered as it is, never sent again. */
  async confirm(id: string, o: { method: MethodFamily; channel?: PaymentContext['channel']; country?: string; tenantRef: string; product: string; forceAccountId?: string }): Promise<PaymentIntent> {
    const lockKey = `orch-confirm:${id}`;
    const claimed = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      const p = await tx.paymentIntent.findUnique({ where: { id } });
      if (!p || p.purpose !== 'ORCHESTRATED' || p.clinicId !== o.tenantRef || p.product !== o.product) throw notFound('PAYMENT_NOT_FOUND', 'Unknown payment');
      if (p.status !== 'CREATED' || p.pspRef) return { p, go: false };
      if (await tx.paymentAttempt.count({ where: { paymentId: id, state: { in: ['STARTED', 'PENDING', 'UNKNOWN'] } } })) return { p, go: false };
      const q = await tx.paymentIntent.update({ where: { id }, data: { status: 'PROCESSING', method: o.method } });
      return { p: q, go: true };
    });
    if (!claimed.go) return claimed.p;
    const p = claimed.p;
    const cp = await this.cp.inForce();
    const m = this.merchantOf(cp.doc, { product: p.product!, tenantRef: p.clinicId, merchantId: p.merchantId ?? undefined });
    const ctx: PaymentContext = { product: p.product!, tenantRef: p.clinicId, merchantId: m.id, country: o.country ?? m.country, currency: p.currency, amountMinor: p.amountMinor, method: o.method, environment: this.environment(), channel: o.channel, bucketKey: p.id, capability: 'HOSTED_CHECKOUT' };
    const merchantAccountIds = new Set(m.accounts.filter((a) => a.status === 'ACTIVE' && (!a.methods || a.methods.includes(o.method))).map((a) => a.providerAccountId));
    const exclude = new Set<string>();
    const suspended = await this.cp.suspendedTargets();
    const blocked = new Map<string, string>();
    for (const a of cp.doc.providerAccounts) { const prov = cp.doc.providers.find((x) => x.id === a.providerId); const r = prov ? adapterFor(prov, a) : { problem: 'PROVIDER_MISSING' }; if ('problem' in r) blocked.set(a.id, r.problem); }
    for (let n = 1; n <= MAX_ATTEMPTS_PER_CONFIRM; n++) {
      const d = route({ doc: cp.doc, configVersion: cp.version, ctx, suspended, merchantAccountIds, merchantPreference: m.accounts.map((a) => a.providerAccountId), exclude, blocked, stats: await this.stats(), forceAccountId: o.forceAccountId });
      const decisionId = await this.storeDecision(p.id, 'LIVE', d, ctx);
      if (!d.chosen) {
        await this.prisma.paymentIntent.update({ where: { id: p.id }, data: { status: n === 1 ? 'CREATED' : 'FAILED' } });
        if (n > 1) await this.pay.queueProductEvent(this.prisma, p.id, 'PROCESSING');
        if (n === 1) throw new ApiError(422, 'NO_ELIGIBLE_PROVIDER', 'No payment provider is available for this payment', { decisionId, reasons: d.candidates.map((c) => ({ reasons: c.reasons })) }); // safe rejection: nothing was sent (scenario G); reasons without account names
        return this.prisma.paymentIntent.findUniqueOrThrow({ where: { id: p.id } });
      }
      const acct = cp.doc.providerAccounts.find((a) => a.id === d.chosen)!; const prov = cp.doc.providers.find((x) => x.id === acct.providerId)!;
      const seq = (await this.prisma.paymentAttempt.count({ where: { paymentId: p.id } })) + 1;
      const att = await this.prisma.paymentAttempt.create({ data: { id: newId('pat'), paymentId: p.id, seq, operation: 'CREATE_SESSION', providerId: prov.id, providerAccountId: acct.id, adapterVersion: prov.adapterVersion, merchantId: m.id, configVersion: cp.version, routingDecisionId: decisionId, environment: acct.environment, amountMinor: p.amountMinor, currency: p.currency, idempotencyKey: `${p.id}:session:${seq}` } });
      const adapter = (adapterFor(prov, acct) as { adapter: PspAdapter }).adapter;
      try {
        const settings = resolvedCaptureSettings(cp, ctx, acct.id, p.captureMode);
        const co = await adapter.createCheckout({ paymentId: p.id, amountMinor: p.amountMinor, currency: p.currency, captureMode: settings.captureMode, threeDsMode: settings.threeDsMode, decimals: CURRENCY_DIGITS[p.currency], rail: o.method === 'wallet' ? 'wallet' : 'card' });
        await this.prisma.$transaction([
          this.prisma.paymentAttempt.update({ where: { id: att.id }, data: { state: 'SUCCEEDED', providerRef: co.pspRef, finishedAt: new Date() } }),
          this.prisma.paymentIntent.update({ where: { id: p.id }, data: { status: 'CREATED', psp: prov.adapter === 'synthetic' ? prov.id : prov.adapter, providerAccountId: acct.id, pspRef: co.pspRef, checkoutUrl: co.checkoutUrl, configVersion: cp.version, pspMode: acct.environment.toLowerCase() } }),
        ]);
        await this.pay.queueProductEvent(this.prisma, p.id, 'PROCESSING');
        return this.prisma.paymentIntent.findUniqueOrThrow({ where: { id: p.id } });
      } catch (e) {
        const v = classifyFailure(e);
        if (v.providerMayHaveActed) {
          // UNKNOWN: the provider may hold a session (or more): no other provider, no blind retry. The payment's provider account is fixed so inquiry and webhooks resolve it.
          await this.prisma.$transaction([
            this.prisma.paymentAttempt.update({ where: { id: att.id }, data: { state: 'UNKNOWN', failureClass: v.failureClass, failureCode: v.code } }),
            this.prisma.paymentIntent.update({ where: { id: p.id }, data: { status: 'UNKNOWN', psp: prov.adapter === 'synthetic' ? prov.id : prov.adapter, providerAccountId: acct.id } }),
          ]);
          await this.pay.queueProductEvent(this.prisma, p.id, 'PROCESSING', undefined, v.failureClass);
          this.log.warn(`unknown outcome payment=${p.id} account=${acct.id} code=${v.code}`);
          return this.prisma.paymentIntent.findUniqueOrThrow({ where: { id: p.id } });
        }
        await this.prisma.paymentAttempt.update({ where: { id: att.id }, data: { state: 'FAILED', failureClass: v.failureClass, failureCode: v.code, finishedAt: new Date() } });
        if (!v.failoverAllowed) { await this.prisma.paymentIntent.update({ where: { id: p.id }, data: { status: 'FAILED' } }); await this.pay.queueProductEvent(this.prisma, p.id, 'PROCESSING', undefined, v.failureClass); return this.prisma.paymentIntent.findUniqueOrThrow({ where: { id: p.id } }); }
        exclude.add(acct.id); // nothing happened at this provider: the next eligible account may be tried
      }
    }
    await this.prisma.paymentIntent.update({ where: { id: p.id }, data: { status: 'FAILED' } });
    await this.pay.queueProductEvent(this.prisma, p.id, 'PROCESSING');
    return this.prisma.paymentIntent.findUniqueOrThrow({ where: { id: p.id } });
  }

  /**
   * Resolve UNKNOWN attempts by asking the ORIGINAL provider account (never another one). PENDING at the provider: the session exists, the payer can still pay (CREATED). CAPTURED or
   * AUTHORIZED: applied through the same idempotent event path as a webhook. FAILED: definitively nothing happened. Still unknown: left UNKNOWN; after 24 h it is escalated (audit) for
   * reconciliation, and never failed over.
   */
  async resolveUnknown(limit = 50): Promise<{ checked: number; resolved: number; escalated: number }> {
    const rows = await this.prisma.paymentAttempt.findMany({ where: { state: 'UNKNOWN' }, orderBy: { startedAt: 'asc' }, take: limit, include: { payment: true } });
    const cp = await this.cp.inForce();
    const out = { checked: 0, resolved: 0, escalated: 0 };
    for (const a of rows) {
      out.checked++;
      let st: Awaited<ReturnType<NonNullable<PspAdapter['status']>>> | null = null;
      try { const ad = await this.adapterForPayment({ id: a.paymentId, providerAccountId: a.providerAccountId }, 'INQUIRY', cp); st = ad?.status ? await ad.status({ pspRef: a.providerRef ?? a.payment.pspRef ?? '', paymentId: a.paymentId }) : null; } catch { st = null; }
      if (st && st.state !== 'UNKNOWN') {
        const ref = st.pspRef ?? a.providerRef ?? null;
        if (st.state === 'FAILED') {
          await this.prisma.$transaction([
            this.prisma.paymentAttempt.update({ where: { id: a.id }, data: { state: 'FAILED', resolvedBy: 'INQUIRY', finishedAt: new Date() } }),
            this.prisma.paymentIntent.updateMany({ where: { id: a.paymentId, status: 'UNKNOWN' }, data: { status: 'FAILED' } }),
          ]);
          await this.pay.queueProductEvent(this.prisma, a.paymentId, 'UNKNOWN');
        } else {
          await this.prisma.$transaction([
            this.prisma.paymentAttempt.update({ where: { id: a.id }, data: { state: 'SUCCEEDED', resolvedBy: 'INQUIRY', providerRef: ref, finishedAt: new Date() } }),
            this.prisma.paymentIntent.updateMany({ where: { id: a.paymentId, status: 'UNKNOWN' }, data: { status: 'CREATED', ...(ref && !a.payment.pspRef ? { pspRef: ref } : {}) } }),
          ]);
          await this.pay.queueProductEvent(this.prisma, a.paymentId, 'UNKNOWN');
          if (st.state === 'CAPTURED' || st.state === 'AUTHORIZED') await this.pay.pollOne(a.paymentId).catch(() => undefined); // same idempotent path as a webhook
        }
        out.resolved++;
      } else if (Date.now() - a.startedAt.getTime() > 24 * 3600_000) {
        const already = await this.prisma.auditLog.count({ where: { action: 'pay.unknown_outcome_escalated', resourceId: a.id } });
        if (!already) { await this.prisma.auditLog.create({ data: { actor: 'system', action: 'pay.unknown_outcome_escalated', resource: 'PaymentAttempt', resourceId: a.id, metadata: { paymentId: a.paymentId, providerAccountId: a.providerAccountId } } }); out.escalated++; }
      }
    }
    return out;
  }

  // ───────────── saved methods (G4, orchestration side) ─────────────

  /** Record a provider token the provider returned after a tokenisation (never a PAN or CVV). MIT needs recorded consent (also a database CHECK). */
  async registerToken(i: { ownerKind: 'PATIENT' | 'ORGANISATION'; ownerRef: string; providerAccountId: string; providerTokenRef: string; brand?: string; last4?: string; expMonth?: number; expYear?: number; mitConsentRef?: string }) {
    const { doc } = await this.cp.inForce();
    if (!doc.providerAccounts.some((a) => a.id === i.providerAccountId)) throw badRequest('PROVIDER_ACCOUNT_UNKNOWN', 'Unknown provider account');
    if (i.last4 !== undefined && !/^\d{4}$/.test(i.last4)) throw badRequest('INVALID_LAST4', 'last4 is four digits');
    return this.prisma.paymentMethodToken.upsert({
      where: { providerAccountId_providerTokenRef: { providerAccountId: i.providerAccountId, providerTokenRef: i.providerTokenRef } },
      create: { id: newId('pmt'), ownerKind: i.ownerKind, ownerRef: i.ownerRef, providerAccountId: i.providerAccountId, providerTokenRef: i.providerTokenRef, brand: i.brand, last4: i.last4, expMonth: i.expMonth, expYear: i.expYear, mitAllowed: !!i.mitConsentRef, consentRef: i.mitConsentRef, consentAt: i.mitConsentRef ? new Date() : null },
      update: {},
    });
  }
  async revokeToken(id: string, ownerRef: string, actor: string) {
    const r = await this.prisma.paymentMethodToken.updateMany({ where: { id, ownerRef, status: { not: 'REVOKED' } }, data: { status: 'REVOKED', revokedAt: new Date(), revokedBy: actor } });
    if (!r.count) throw notFound('SAVED_METHOD_NOT_FOUND', 'Unknown saved method');
    return { id, status: 'REVOKED' };
  }
  listTokens(ownerRef: string) {
    return this.prisma.paymentMethodToken.findMany({ where: { ownerRef, status: { in: ['ACTIVE', 'SUSPENDED', 'EXPIRED'] } }, select: { id: true, methodFamily: true, brand: true, last4: true, expMonth: true, expYear: true, mitAllowed: true, status: true, createdAt: true } });
  }

  /**
   * Charge a saved method. The token is bound to ONE provider account, so there is no routing and never a failover: an unknown outcome is UNKNOWN (resolved by the original provider),
   * a refusal is final. MIT (merchant-initiated: renewals, commission collection) only with recorded consent. Idempotent on the caller's key. The capture goes through the same
   * verified-event path as a webhook, so the ledger, the outbox and the product event are the ordinary ones.
   */
  async chargeSavedMethod(i: { product: string; tenantRef: string; tokenId: string; ownerRef: string; amountMinor: number; currency: string; initiator: 'CIT' | 'MIT'; idempotencyKey: string; subject: { type: string; id: string } }) {
    if (!payOrchestrationOn()) throw new ApiError(404, 'FEATURE_DISABLED', 'Kiorly Pay orchestration is not enabled');
    const key = `${i.product}:${i.tenantRef}:tok:${i.idempotencyKey}`;
    const prior = await this.prisma.paymentIntent.findUnique({ where: { idempotencyKey: key } });
    if (prior) return prior;
    const t = await this.prisma.paymentMethodToken.findUnique({ where: { id: i.tokenId } });
    if (!t || t.ownerRef !== i.ownerRef) throw notFound('SAVED_METHOD_NOT_FOUND', 'Unknown saved method');
    if (t.status !== 'ACTIVE') throw conflict('SAVED_METHOD_NOT_ACTIVE', `The saved method is ${t.status}`);
    if (i.initiator === 'MIT' && !(t.mitAllowed && t.consentAt)) throw conflict('MIT_CONSENT_MISSING', 'A merchant-initiated charge needs the payer\'s recorded consent');
    const cp = await this.cp.inForce();
    const m = this.merchantOf(cp.doc, { product: i.product, tenantRef: i.tenantRef });
    const acct = cp.doc.providerAccounts.find((a) => a.id === t.providerAccountId); const prov = acct && cp.doc.providers.find((x) => x.id === acct.providerId);
    if (!acct || !prov) throw conflict('PROVIDER_ACCOUNT_UNKNOWN', 'The saved method\'s provider account is not configured');
    if (!m.accounts.some((a) => a.providerAccountId === acct.id && a.status === 'ACTIVE')) throw new ApiError(403, 'MERCHANT_SCOPE', 'The saved method belongs to a provider account this merchant does not use');
    if (!lifecycleAllows(acct.lifecycle, 'NEW_PAYMENT') || (await this.cp.suspendedTargets()).has(acct.id)) throw conflict('PROVIDER_LIFECYCLE', `Provider account ${acct.id} takes no new payments (${acct.lifecycle}); the payer re-enrols with another provider`);
    const grant = acct.capabilities.find((g) => g.capability === 'TOKEN_CHARGE' && g.methods.includes(t.methodFamily as MethodFamily));
    if (!grant || !Object.entries(grant.layers).every(([k, v]) => v || (k === 'productionApproved' && acct.environment !== 'LIVE'))) throw conflict('CAPABILITY_NOT_AVAILABLE', 'Token charging is not available on this provider account');
    const r = adapterFor(prov, acct); if ('problem' in r) throw conflict('ADAPTER_UNAVAILABLE', r.problem);
    if (!r.adapter.chargeToken) throw conflict('CAPABILITY_NOT_AVAILABLE', 'The provider adapter has no token charge');
    const id = newId('pay');
    await this.prisma.paymentIntent.create({ data: { id, clinicId: i.tenantRef, merchantId: m.id, operatingModel: m.operatingModel, product: i.product, productRef: `${i.subject.type}:${i.subject.id}`.slice(0, 200), amountMinor: i.amountMinor, currency: i.currency, psp: prov.adapter === 'synthetic' ? prov.id : prov.adapter, providerAccountId: acct.id, purpose: 'ORCHESTRATED', orderRef: `${i.subject.type}:${i.subject.id}`.slice(0, 200), captureMode: 'AUTO', method: t.methodFamily, configVersion: cp.version, idempotencyKey: key, requestHash: i.initiator, status: 'PROCESSING' } });
    const att = await this.prisma.paymentAttempt.create({ data: { id: newId('pat'), paymentId: id, seq: 1, operation: 'TOKEN_CHARGE', providerId: prov.id, providerAccountId: acct.id, adapterVersion: prov.adapterVersion, merchantId: m.id, configVersion: cp.version, environment: acct.environment, amountMinor: i.amountMinor, currency: i.currency, idempotencyKey: `${id}:token:1` } });
    try {
      const out = await r.adapter.chargeToken({ paymentId: id, tokenRef: t.providerTokenRef, amountMinor: i.amountMinor, currency: i.currency, initiator: i.initiator, idempotencyKey: att.idempotencyKey });
      await this.prisma.$transaction([
        this.prisma.paymentAttempt.update({ where: { id: att.id }, data: { state: out.state === 'PENDING' ? 'PENDING' : 'SUCCEEDED', providerRef: out.pspRef, finishedAt: out.state === 'PENDING' ? null : new Date() } }),
        this.prisma.paymentIntent.update({ where: { id }, data: { status: 'CREATED', pspRef: out.pspRef } }),
      ]);
      if (out.state !== 'PENDING') await this.pay.ingestVerifiedEvent(prov.adapter === 'synthetic' ? prov.id : prov.adapter, { eventId: `token:${id}:${out.state}`, type: out.state === 'CAPTURED' ? 'payment.captured' : 'payment.authorized', pspRef: out.pspRef, paymentId: id, amountMinor: i.amountMinor, currency: i.currency, occurredAt: new Date().toISOString() }, 'token');
    } catch (e) {
      const v = classifyFailure(e);
      const unknown = v.providerMayHaveActed;
      await this.prisma.$transaction([
        this.prisma.paymentAttempt.update({ where: { id: att.id }, data: { state: unknown ? 'UNKNOWN' : 'FAILED', failureClass: v.failureClass, failureCode: v.code, ...(unknown ? {} : { finishedAt: new Date() }) } }),
        this.prisma.paymentIntent.update({ where: { id }, data: { status: unknown ? 'UNKNOWN' : 'FAILED' } }),
      ]);
      await this.pay.queueProductEvent(this.prisma, id, 'PROCESSING', undefined, v.failureClass);
    }
    return this.prisma.paymentIntent.findUniqueOrThrow({ where: { id } });
  }

  /** G9: capture an authorised payment (full or less), with its own provider account. Idempotent per payment: a second call is a no-op once captured or requested. */
  async capture(id: string, scope: { tenantRef: string; product: string }, actor: string, amountMinor?: number) {
    const p = await this.get(id, scope);
    if (p.status === 'CAPTURED' || p.status === 'PARTIALLY_REFUNDED' || p.status === 'REFUNDED') return p;
    if (p.status !== 'AUTHORIZED') throw conflict('NOT_AUTHORIZED', `Payment is ${p.status}`);
    if (amountMinor !== undefined && (amountMinor <= 0 || amountMinor > p.amountMinor)) throw badRequest('INVALID_AMOUNT', 'A capture cannot exceed the authorised amount');
    await this.pay.captureAuthorized(p.id, actor);
    return this.get(id, scope);
  }

  async cancel(id: string, scope: { tenantRef: string; product: string }, actor: string) {
    const p = await this.get(id, scope);
    if (p.status === 'CREATED' && !p.pspRef) { await this.prisma.paymentIntent.update({ where: { id }, data: { status: 'VOIDED', voidedAt: new Date() } }); return this.get(id, scope); }
    if (p.status === 'AUTHORIZED') { await this.pay.voidAuthorized(p.id, actor, 'PRODUCT_CANCEL'); return this.get(id, scope); }
    if (p.status === 'VOIDED') return p;
    throw conflict('NOT_CANCELABLE', `Payment is ${p.status}`);
  }

  // ───────────── helpers ─────────────
  private environment(): PayEnvironment {
    const env = payEnvironment();
    const problem = payEnvironmentProblem();
    if (problem) throw new ApiError(503, 'PAY_ENVIRONMENT_REFUSED', problem); // fail closed: no payment in a mode the deployment may not use
    return env;
  }
  private async storeDecision(paymentId: string | null, mode: 'LIVE' | 'SHADOW' | 'SIMULATION', d: RouteDecision, ctx: PaymentContext) {
    const id = newId('prd');
    await this.prisma.payRoutingDecision.create({ data: { id, paymentId, mode, configVersion: d.configVersion, policyLabel: d.policyLabel, ruleId: d.ruleId, strategy: d.strategy, canary: d.canary, override: d.override, chosen: d.chosen, ordered: d.ordered, candidates: d.candidates as never, shadow: (d.shadow ?? undefined) as never, context: { country: ctx.country, currency: ctx.currency, method: ctx.method, product: ctx.product, amountMinor: ctx.amountMinor, merchantId: ctx.merchantId ?? null, environment: ctx.environment } } });
    return id;
  }
  /** Observed session outcomes per account over the last 7 days (success = the session was created). Counted, never modelled. */
  private async stats() {
    const g = await this.prisma.paymentAttempt.groupBy({ by: ['providerAccountId', 'state'], where: { operation: 'CREATE_SESSION', startedAt: { gte: new Date(Date.now() - 7 * 86400_000) } }, _count: { _all: true } });
    const out: Record<string, { attempts: number; successes: number }> = {};
    for (const r of g) { const s = (out[r.providerAccountId] ??= { attempts: 0, successes: 0 }); s.attempts += r._count._all; if (r.state === 'SUCCEEDED') s.successes += r._count._all; }
    return out;
  }

  /** Product-facing state (mandate section 9: pending and unknown are never collapsed into failed). */
  static stateOf(p: Pick<PaymentIntent, 'status' | 'pspRef' | 'checkoutUrl'>): IntentState { return intentStateOf(p); }

  static nextAction(p: Pick<PaymentIntent, 'status' | 'checkoutUrl'>): NextAction {
    if (p.status === 'CREATED' && p.checkoutUrl) return { type: 'redirect', url: p.checkoutUrl };
    if (p.status === 'PROCESSING' || p.status === 'UNKNOWN') return { type: 'pending', pollAfterMs: 5000 };
    return { type: 'none' };
  }
  static requestHash(body: unknown) { return createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex'); }
}

function resolvedCaptureSettings(cp: InForce, ctx: PaymentContext, accountId: string, requested: string | null) {
  // scoped overrides (mandate section 12) decide capture and 3DS; a locked wider setting wins over the product's request
  const r = resolveSettings(cp.doc, { environment: ctx.environment, country: ctx.country, product: ctx.product, tenantRef: ctx.tenantRef, merchantId: ctx.merchantId, providerAccountId: accountId, method: ctx.method, currency: ctx.currency }, { captureMode: requested ?? 'AUTO', threeDsMode: 'PREFERRED' });
  const lockedCapture = r.trace.some((t) => t.key === 'captureMode' && t.locked);
  return { captureMode: (lockedCapture ? r.settings.captureMode : requested ?? r.settings.captureMode) as 'AUTO' | 'MANUAL', threeDsMode: r.settings.threeDsMode as 'REQUIRED' | 'PREFERRED' | 'OFF' };
}
