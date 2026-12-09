import request from 'supertest';
import { createCtx, TestCtx } from './harness';

/** V4.2 item 4: the EMPI routes are authenticated, operator-only, step-up protected and never accept a caller-supplied verifier or level. */
describe('EMPI HTTP authorization', () => {
  let c: TestCtx;
  beforeAll(async () => { c = await createCtx(); }, 120_000);
  afterAll(async () => { await c.app.close(); });
  const tok = async (roles: string[], mfa = false, sub = `u_${roles.join('_')}`) =>
    `Bearer ${await c.token({ sub, roles, claims: mfa ? { acr: 'urn:kiorex:acr:mfa', auth_time: Math.floor(Date.now() / 1000) } : {} })}`;
  const http = () => request(c.app.getHttpServer());
  const base = '/api/v1/admin/empi';

  it('401 without a token, 403 for non-operators including Kiorly roles', async () => {
    expect((await http().post(`${base}/masters`)).status).toBe(401);
    for (const roles of [['patient'], ['provider_admin'], ['support'], ['kiorly_support']]) {
      expect((await http().post(`${base}/masters`).set('Authorization', await tok(roles))).status).toBe(403);
    }
  });

  it('sensitive writes need step-up; approval needs super_admin', async () => {
    const plain = await tok(['ops_admin']);
    expect((await http().post(`${base}/proposals`).set('Authorization', plain).send({})).body.code).toBe('STEP_UP_REQUIRED');
    const ops = await tok(['ops_admin'], true);
    expect((await http().post(`${base}/proposals/x/approve`).set('Authorization', ops)).status).toBe(403);
  });

  it('operator creates a master; body fields cannot set the assurance level', async () => {
    const ops = await tok(['ops_admin'], true);
    const m = await http().post(`${base}/masters`).set('Authorization', ops).send({ level: 'IA4', status: 'MERGED' });
    expect(m.status).toBe(201);
    const a = await http().get(`${base}/masters/${m.body.kupid}/assurance`).set('Authorization', ops);
    expect(a.body.level).toBe('IA0');
    const link = await http().post(`${base}/mappings`).set('Authorization', ops).send({ kupid: m.body.kupid, orgRef: 'o1', localPatientRef: 'p1', assurance: 'IA4' });
    expect(link.body.code).toBe('LINK_NOT_AUTHORIZED');
  });
});
