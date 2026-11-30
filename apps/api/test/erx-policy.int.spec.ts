import { createCtx, TestCtx } from './harness';

/** eRx policies (founder 30 Nov 2026): validity default 14 and minimum signature trust level, editable by ops and super admin, audited. */
describe('eRx policies via the ops console policy API', () => {
  let c: TestCtx; let ops: { Authorization: string }; let sa: { Authorization: string }; let nobody: { Authorization: string };
  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => { await c.reset(); ops = await c.as('ops1', { roles: ['ops_admin'] }); sa = await c.as('sa1', { roles: ['super_admin', 'ops_admin'] }); nobody = await c.as('sub_x'); });
  const get = async (h: { Authorization: string }, market = 'EG') => (await c.http().get(`/api/v1/admin/policy?market=${market}`).set(h).expect(200)).body.items as Array<{ key: string; value: Record<string, unknown>; source: string; proposedDefault: boolean }>;

  it('ships the defaults: 14 days, L2 for standard and chronic', async () => {
    const items = await get(ops);
    expect(items.find((i) => i.key === 'erx.validity_days')).toMatchObject({ value: { days: 14 }, source: 'PROPOSED_DEFAULT' });
    expect(items.find((i) => i.key === 'erx.min_trust')).toMatchObject({ value: { STANDARD: 'L2', CHRONIC: 'L2' } });
  });

  it('ops may set validity per market, it applies to that market only, and the change is audited', async () => {
    await c.http().put('/api/v1/admin/policy/erx.validity_days').set(ops).send({ scope: 'MARKET', scopeId: 'EG', value: { days: 30 }, note: 'pilot' }).expect(200);
    expect((await get(ops, 'EG')).find((i) => i.key === 'erx.validity_days')).toMatchObject({ value: { days: 30 }, source: 'MARKET' });
    expect((await get(ops, 'AE')).find((i) => i.key === 'erx.validity_days')).toMatchObject({ value: { days: 14 }, source: 'PROPOSED_DEFAULT' });
    const audit = await c.prisma.auditLog.findFirst({ where: { action: 'policy.set', resourceId: 'erx.validity_days:MARKET:EG' } });
    expect(audit?.actor).toBe('ops1');
    await c.http().delete('/api/v1/admin/policy/erx.validity_days?scope=MARKET&scopeId=EG').set(ops).expect(200);
    expect((await get(ops)).find((i) => i.key === 'erx.validity_days')).toMatchObject({ value: { days: 14 } });
  });

  it('rejects out-of-range validity and unknown or controlled trust settings (400), and trust has no ORG scope', async () => {
    for (const days of [0, 91, 2.5]) await c.http().put('/api/v1/admin/policy/erx.validity_days').set(ops).send({ scope: 'GLOBAL', value: { days } }).expect(400);
    await c.http().put('/api/v1/admin/policy/erx.min_trust').set(ops).send({ scope: 'GLOBAL', value: { STANDARD: 'L2', CHRONIC: 'L2', CONTROLLED: 'L1' } }).expect(400);
    await c.http().put('/api/v1/admin/policy/erx.min_trust').set(ops).send({ scope: 'GLOBAL', value: { STANDARD: 'L0', CHRONIC: 'L2' } }).expect(400);
    await c.http().put('/api/v1/admin/policy/erx.min_trust').set(ops).send({ scope: 'ORG', scopeId: 'org1', value: { STANDARD: 'L3', CHRONIC: 'L3' } }).expect(400);
    await c.http().put('/api/v1/admin/policy/erx.min_trust').set(ops).send({ scope: 'MARKET', scopeId: 'EG', value: { STANDARD: 'L3', CHRONIC: 'L3' } }).expect(200);
    expect((await get(sa)).find((i) => i.key === 'erx.min_trust')).toMatchObject({ value: { STANDARD: 'L3', CHRONIC: 'L3' }, source: 'MARKET' });
  });

  it('ops cannot change money policies (super admin only); a non-ops user cannot touch any', async () => {
    const dep = { enabled: true, percentBps: 500, capMajor: 100 };
    await c.http().put('/api/v1/admin/policy/pay.deposit_default').set(ops).send({ scope: 'GLOBAL', value: dep }).expect(403);
    await c.http().put('/api/v1/admin/policy/pay.deposit_default').set(sa).send({ scope: 'GLOBAL', value: dep }).expect(200);
    await c.http().put('/api/v1/admin/policy/erx.validity_days').set(nobody).send({ scope: 'GLOBAL', value: { days: 20 } }).expect(403);
  });
});
