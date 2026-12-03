import { createCtx, TestCtx } from './harness';
import { OutboxService } from '../src/outbox/outbox-public';
import { PayService } from '../src/pay/pay-public';
import { PharmacyService } from '../src/pharmacy/pharmacy.service';
import { SyntheticPspAdapter } from '../src/pay/orchestration/adapter-registry';
import { GrowthConfigService } from '../src/growth/growth-public';
import { activate, baseDoc } from './pay-orchestration-fixtures';

/**
 * WS5 (mandate section 32): late successes and closed reservations are handled safely. A provider may still charge after the order or booking was closed
 * (cancelled while waiting for payment, rejected, hold expired). Money taken for something that no longer exists is refunded in full, once; nothing is fulfilled.
 * Today's path (sandbox PSP): pharmacy and lab orders cannot bind to the orchestrator yet (the control plane refuses a ph:/lab: tenant reference; reported to WS2).
 * The fix sits in the order payment handlers, so it covers both paths.
 */
describe('WS5 late success: closed orders and bookings are refunded, never fulfilled', () => {
  let c: TestCtx;
  const flush = async () => { for (let i = 0; i < 6; i++) await c.get(OutboxService).processBatch(200); };
  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => { await c.reset(); });
  const webhook = async (_type: 'payment.captured', id: string) => { await c.http().post(`/api/v1/pay/fake-checkout/${id}/complete`).send({ outcome: 'pay' }).expect(200); await flush(); };

  it('pharmacy: the order was cancelled while waiting for payment, then the provider charged: full refund once, the order stays cancelled and is never sent to the pharmacy', async () => {
    const pay = c.get(PayService);
    await c.prisma.pharmacyOrder.create({ data: { id: 'kx_ph_late1', sub: 'sub_amira', pharmacyId: 'ph_1', status: 'PENDING_PAYMENT', items: [], subtotalMinor: 8000, totalMinor: 8000, deliveryMethod: 'PICKUP' } as never });
    const p = await pay.createOrderIntent({ orderRef: 'kx_ph_late1', purpose: 'PHARMACY', sub: 'sub_amira', partnerId: 'ph:ph_1', amountMinor: 8000, currency: 'EGP' });
    await c.prisma.pharmacyOrder.update({ where: { id: 'kx_ph_late1' }, data: { paymentId: p.id } });
    await pay.refundOrder(p.id, 'CANCELLED'); // what the patient's cancel does while the payment is open: the payment is marked FAILED
    await c.prisma.pharmacyOrder.update({ where: { id: 'kx_ph_late1' }, data: { status: 'CANCELLED' } });
    await webhook('payment.captured', p.id); // the provider charged after all
    const refunds = await c.prisma.refund.findMany({ where: { paymentId: p.id } });
    expect(refunds).toHaveLength(1);
    expect(refunds[0].amountMinor).toBe(8000);
    expect((await c.prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: 'kx_ph_late1' } })).status).toBe('CANCELLED');
    await c.get(PharmacyService).onPaid('kx_ph_late1'); // the outbox retries a handler: a second delivery refunds nothing more
    expect(await c.prisma.refund.count({ where: { paymentId: p.id } })).toBe(1);
    expect(await c.prisma.auditLog.count({ where: { action: 'pharmacy.payment_for_closed_order', resourceId: 'kx_ph_late1' } })).toBe(1);
  });

  it('lab: a payment captured for a booking already rejected is refunded in full once; a booking still waiting for payment is paid normally', async () => {
    const pay = c.get(PayService);
    const mk = (id: string, status: string) => c.prisma.labBooking.create({ data: { id, sub: 'sub_amira', labId: 'lab_1', tests: [], collectionType: 'WALK_IN', slotStartsAt: new Date(Date.now() + 86400_000), slotEndsAt: new Date(Date.now() + 90000_000), status, subtotalMinor: 5000, totalMinor: 5000 } as never });
    await mk('kx_lb_late1', 'PENDING_PAYMENT'); await mk('kx_lb_ok1', 'PENDING_PAYMENT');
    const late = await pay.createOrderIntent({ orderRef: 'kx_lb_late1', purpose: 'LAB', sub: 'sub_amira', partnerId: 'lab:lab_1', amountMinor: 5000, currency: 'EGP' });
    const ok = await pay.createOrderIntent({ orderRef: 'kx_lb_ok1', purpose: 'LAB', sub: 'sub_amira', partnerId: 'lab:lab_1', amountMinor: 5000, currency: 'EGP' });
    await c.prisma.labBooking.update({ where: { id: 'kx_lb_late1' }, data: { status: 'REJECTED', paymentId: late.id } as never });
    await c.prisma.labBooking.update({ where: { id: 'kx_lb_ok1' }, data: { paymentId: ok.id } as never });
    await webhook('payment.captured', late.id);
    await webhook('payment.captured', ok.id);
    expect(await c.prisma.refund.count({ where: { paymentId: late.id } })).toBe(1);
    expect((await c.prisma.labBooking.findUniqueOrThrow({ where: { id: 'kx_lb_late1' } })).status).toBe('REJECTED');
    expect(await c.prisma.refund.count({ where: { paymentId: ok.id } })).toBe(0);
    expect((await c.prisma.labBooking.findUniqueOrThrow({ where: { id: 'kx_lb_ok1' } })).status).not.toBe('PENDING_PAYMENT'); // paid, then handed on as before
  });

  it('pharmacy, orchestrated (bound, purpose kept): cancelled while open, then the synthetic provider charged: refunded in full once at the same provider', async () => {
    process.env.KX_PAY_ORCHESTRATION = 'true'; process.env.KX_PAY_MARKETPLACE_ORCHESTRATED = 'true'; process.env.GROWTH_CONFIG_DAILY_VERSION_BUDGET = '50';
    try {
      SyntheticPspAdapter.reset(); c.get(GrowthConfigService).invalidate();
      const d = baseDoc(); d.routing.rules = [{ id: 'synth_first', match: {}, order: ['acct_synth_eg'] }] as never;
      d.merchants.push({ id: 'm_ph1', tenantRef: 'ph:ph_1', product: 'kiorex', country: 'EG', operatingModel: 'MARKETPLACE', status: 'ACTIVE', kybStatus: 'PROVIDER_MANAGED_PENDING', accounts: [{ providerAccountId: 'acct_synth_eg', status: 'ACTIVE' }] } as never);
      await activate(c, d);
      const pay = c.get(PayService);
      await c.prisma.pharmacyOrder.create({ data: { id: 'kx_ph_late2', sub: 'sub_amira', pharmacyId: 'ph_1', status: 'PENDING_PAYMENT', items: [], subtotalMinor: 6000, totalMinor: 6000, deliveryMethod: 'PICKUP' } as never });
      const p = await pay.createOrderIntent({ orderRef: 'kx_ph_late2', purpose: 'PHARMACY', sub: 'sub_amira', partnerId: 'ph:ph_1', amountMinor: 6000, currency: 'EGP' });
      expect(p).toMatchObject({ purpose: 'PHARMACY', product: 'kiorex', providerAccountId: 'acct_synth_eg' });
      await c.prisma.pharmacyOrder.update({ where: { id: 'kx_ph_late2' }, data: { paymentId: p.id } });
      await pay.refundOrder(p.id, 'CANCELLED');
      await c.prisma.pharmacyOrder.update({ where: { id: 'kx_ph_late2' }, data: { status: 'CANCELLED' } });
      const fresh = await c.prisma.paymentIntent.findUniqueOrThrow({ where: { id: p.id } });
      const ev = JSON.stringify({ eventId: `cap_${p.id}`, type: 'payment.captured', pspRef: fresh.pspRef, paymentId: p.id, amountMinor: 6000, currency: 'EGP', occurredAt: new Date().toISOString() });
      await c.http().post('/api/v1/pay/webhooks/synth').set('content-type', 'application/json').set('x-synthetic-signature', SyntheticPspAdapter.sign(ev)).send(ev).expect(200);
      await flush();
      expect(await c.prisma.refund.count({ where: { paymentId: p.id } })).toBe(1);
      expect(SyntheticPspAdapter.calls.filter((x) => x.op === 'refund')).toHaveLength(1); // the payment's own provider account
      expect((await c.prisma.pharmacyOrder.findUniqueOrThrow({ where: { id: 'kx_ph_late2' } })).status).toBe('CANCELLED');
    } finally { delete process.env.KX_PAY_ORCHESTRATION; delete process.env.KX_PAY_MARKETPLACE_ORCHESTRATED; delete process.env.GROWTH_CONFIG_DAILY_VERSION_BUDGET; }
  });
});
