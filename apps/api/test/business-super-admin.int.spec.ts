import { flagOwner } from '../src/auth/internal-roles';
import { createCtx, TestCtx } from './harness';

/**
 * Kiorly for Business has its OWN super admin (founder request 12 Dec 2026), strictly separate from the marketplace super admin.
 * Two-way separation: the marketplace super_admin never changes a Business-owned flag, the Business super admin never changes a marketplace one,
 * a token holding both is refused (FORBIDDEN_MIXED_ROLES), every change needs a fresh MFA step-up and is audited. Roles and sub are synthetic; no real credential.
 */
describe('Business super admin: console separation', () => {
  let c: TestCtx; let mkt: { Authorization: string }; let biz: { Authorization: string }; let bizNoMfa: { Authorization: string };
  const body = (value: 'OFF' | 'ON') => ({ scope: 'GLOBAL', value, reason: 'console separation test', ticket: 'T-BSA' });
  const put = (key: string, h: { Authorization: string }, value: 'OFF' | 'ON' = 'OFF') => c.http().put(`/api/v1/admin/flags/${key}/values`).set(h).send(body(value));
  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => {
    await c.reset();
    mkt = await c.as('mkt_sa', { roles: ['super_admin'] });
    biz = await c.as('biz_sa', { roles: ['business_super_admin'] });
    bizNoMfa = await c.as('biz_sa', { roles: ['business_super_admin'], noStepUp: true });
  });

  it('each console lists only its own flags, every row tagged with the owning console; together they cover the whole catalogue', async () => {
    const m = (await c.http().get('/api/v1/admin/flags').set(mkt).expect(200)).body as Array<{ key: string; product: string; console: string }>;
    const b = (await c.http().get('/api/v1/admin/flags').set(biz).expect(200)).body as Array<{ key: string; product: string; console: string }>;
    expect(m.length).toBeGreaterThan(0); expect(b.length).toBeGreaterThan(0);
    expect(m.every((f) => f.console === 'marketplace' && flagOwner(f.product) === 'marketplace')).toBe(true);
    expect(b.every((f) => f.console === 'business' && flagOwner(f.product) === 'business')).toBe(true);
    expect(m.some((f) => f.key === 'kiorex.reviews')).toBe(true); expect(b.some((f) => f.key === 'clinic.waitlist_autofill')).toBe(true);
    expect(await c.prisma.flagDefinition.count()).toBe(m.length + b.length);
  });

  it('TWO-WAY SWEEP: no flag of the other console can be changed, by either super admin (403 FORBIDDEN_CONSOLE_SCOPE, nothing written)', async () => {
    const defs = await c.prisma.flagDefinition.findMany({ select: { key: true, product: true } });
    const bad: string[] = [];
    for (const d of defs) {
      const owner = flagOwner(d.product);
      const h = owner === 'business' ? mkt : biz; // the OTHER console
      const r = await put(d.key, h);
      if (r.status !== 403 || r.body.code !== 'FORBIDDEN_CONSOLE_SCOPE') bad.push(`${d.key} ${owner} -> ${r.status} ${r.body.code}`);
    }
    expect(bad).toEqual([]);
    expect(await c.prisma.flagValue.count()).toBe(0);
    expect(await c.prisma.flagAudit.count({ where: { event: 'TOGGLE' } })).toBe(0);
  }, 300_000);

  it('the Business super admin flips a Business flag OFF then ON with a fresh step-up; two audit rows name the actor, reason and ticket; one-click disable', async () => {
    expect((await put('clinic.waitlist_autofill', biz, 'OFF')).status).toBe(200);
    expect((await put('clinic.waitlist_autofill', biz, 'ON')).status).toBe(200);
    const rows = await c.prisma.flagAudit.findMany({ where: { flagKey: 'clinic.waitlist_autofill', event: 'TOGGLE' }, orderBy: { createdAt: 'asc' } });
    expect(rows.map((r) => r.newValue)).toEqual(['OFF', 'ON']);
    expect(rows.every((r) => r.actor === 'biz_sa' && r.reason === 'console separation test' && r.ticket === 'T-BSA')).toBe(true);
    const own = new Set((await c.prisma.flagDefinition.findMany({ select: { key: true, product: true } })).filter((d) => flagOwner(d.product) === 'business').map((d) => d.key));
    const trail = (await c.http().get('/api/v1/admin/flags/audit').set(biz).expect(200)).body as Array<{ flagKey: string }>;
    expect(trail.length).toBeGreaterThanOrEqual(2); expect(trail.every((r) => own.has(r.flagKey))).toBe(true);
    expect((await c.http().get('/api/v1/admin/flags/audit?flagKey=kiorex.reviews').set(biz)).body.code).toBe('FORBIDDEN_CONSOLE_SCOPE');
  });

  it('a Business flag change without a fresh MFA step-up is refused (401 STEP_UP_REQUIRED) and writes nothing', async () => {
    const r = await put('clinic.waitlist_autofill', bizNoMfa);
    expect([r.status, r.body.code]).toEqual([401, 'STEP_UP_REQUIRED']);
    expect(await c.prisma.flagValue.count()).toBe(0);
  });

  it('the marketplace super admin still flips a marketplace flag; the Business super admin cannot', async () => {
    expect((await put('kiorex.reviews', mkt)).status).toBe(200);
    expect((await put('kiorex.reviews', biz, 'ON')).body.code).toBe('FORBIDDEN_CONSOLE_SCOPE');
  });

  it('a token that holds both super admin roles is refused everywhere (FORBIDDEN_MIXED_ROLES), in both directions', async () => {
    for (const roles of [['super_admin', 'business_super_admin'], ['business_super_admin', 'ops_admin'], ['business_super_admin', 'patient']]) {
      const h = await c.as('mix', { roles });
      for (const path of ['/api/v1/admin/flags', '/api/v1/admin/internal/me']) {
        const r = await c.http().get(path).set(h);
        expect([roles.join('+'), path, r.status, r.body.code]).toEqual([roles.join('+'), path, 403, 'FORBIDDEN_MIXED_ROLES']);
      }
      expect((await put('kiorex.reviews', h)).body.code).toBe('FORBIDDEN_MIXED_ROLES');
    }
  });

  it('the Business super admin is deny-by-default on marketplace-only routes, and a non-admin cannot toggle', async () => {
    for (const [m, path] of [['post', '/api/v1/admin/internal/legal/seal-verify'], ['post', '/api/v1/admin/flags/sweep'], ['post', '/api/v1/admin/flags/definitions']] as const) {
      const r = await (c.http() as any)[m](path).set(biz).send({});
      expect([path, r.status]).toEqual([path, 403]);
    }
    expect((await c.http().put('/api/v1/admin/flags/products/kiorex').set(biz).send({ active: true })).body.code).toBe('FORBIDDEN_CONSOLE_SCOPE'); // a marketplace product registration
    for (const roles of [['ops_admin'], ['finance'], ['kiorly_admin'], ['kiorly_ops'], ['patient']]) {
      const r = await put('clinic.waitlist_autofill', await c.as('x1', { roles }));
      expect([roles[0], r.status]).toEqual([roles[0], 403]);
    }
  });

  it('a shared launch gate is recorded per console: the Business super admin records only its own flags, never the marketplace ones', async () => {
    const g = { approver: 'test fixture', approvedOn: '2027-01-01', documentUrl: 'https://example.test/ghv1' };
    const r = await c.http().put('/api/v1/admin/gates/GHV1').set(biz).send(g).expect(200);
    expect(r.body.flags).toContain('clinic.home_visits'); expect(r.body.flags).not.toContain('kiorex.home_visits');
    const r2 = await c.http().put('/api/v1/admin/gates/GHV1').set(mkt).send(g).expect(200);
    expect(r2.body.flags).toContain('kiorex.home_visits'); expect(r2.body.flags).not.toContain('clinic.home_visits');
  });

  it('dashboards and staff stay inside the console: Business opens only kiorly dashboards, the marketplace super admin only kiorex ones', async () => {
    expect((await c.http().get('/api/v1/admin/internal/dashboards/operations?brand=kiorly').set(biz)).status).toBe(200);
    expect((await c.http().get('/api/v1/admin/internal/dashboards/operations?brand=kiorex').set(biz)).status).toBe(403);
    expect((await c.http().get('/api/v1/admin/internal/dashboards/operations?brand=kiorex').set(mkt)).status).toBe(200);
    expect((await c.http().get('/api/v1/admin/internal/dashboards/operations?brand=kiorly').set(mkt)).status).toBe(403);
    expect((await c.http().get('/api/v1/admin/internal/staff?brand=kiorly').set(biz)).status).toBe(200);
    expect((await c.http().get('/api/v1/admin/internal/staff?brand=kiorex').set(biz)).status).toBe(403);
    expect((await c.http().get('/api/v1/admin/internal/staff?brand=kiorly').set(mkt)).status).toBe(403);
  });
});
