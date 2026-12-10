import { createCtx, TestCtx } from './harness';

/** Dashboard arrangements (ADR-112): own rows only, staff only, nothing but ids, sizes and option values is stored, stale saves conflict. */
describe('dashboard layouts', () => {
  let c: TestCtx;
  const as = async (sub: string, roles: string[]) => ({ Authorization: `Bearer ${await c.token({ sub, roles })}` });
  const url = '/api/v1/admin/dashboard-layouts/ops-admin?context=console';
  const layout = (extra: Record<string, unknown> = {}) => ({
    schemaVersion: 1, templateId: 'ops-admin', templateVersion: 1, dashboardId: 'ops-admin',
    instances: [{ instanceId: 'safety-1', typeId: 'safety', schemaVersion: 1, size: 'm', hidden: false, ...extra }],
  });
  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => { await c.reset(); });

  it('saves and reads the caller own arrangement, never another person one', async () => {
    const a = await as('staff_a', ['ops_admin']);
    expect((await c.http().get(url).set(a).expect(200)).body).toEqual({ layout: null, revision: null });
    expect((await c.http().put(url).set(a).send({ layout: layout(), revision: null }).expect(200)).body).toEqual({ ok: true, revision: '1' });
    expect((await c.http().get(url).set(a).expect(200)).body.layout.instances).toHaveLength(1);
    expect((await c.http().get(url).set(await as('staff_b', ['ops_admin'])).expect(200)).body.layout).toBeNull();
  });

  it('answers a stale save with the current revision and does not overwrite', async () => {
    const a = await as('staff_a', ['ops_admin']);
    await c.http().put(url).set(a).send({ layout: layout(), revision: null }).expect(200);
    expect((await c.http().put(url).set(a).send({ layout: layout(), revision: null }).expect(200)).body).toMatchObject({ ok: false, conflict: true, revision: '1' });
    await c.http().put(url).set(a).send({ layout: layout({ size: 'xl' }), revision: '1' }).expect(200);
    expect((await c.http().put(url).set(a).send({ layout: layout(), revision: '1' }).expect(200)).body).toMatchObject({ ok: false, revision: '2', layout: { instances: [{ size: 'xl' }] } });
  });

  it('keeps only ids, sizes and option values, and refuses anything else', async () => {
    const a = await as('staff_a', ['ops_admin']);
    const dirty = { ...layout({ note: 'Mona Hassan', options: { range: '7d', who: 'Mona Hassan' } }), patient: '+201099887766' };
    await c.http().put(url).set(a).send({ layout: dirty, revision: null }).expect(200);
    const stored = JSON.stringify((await c.http().get(url).set(a)).body.layout);
    expect(stored).not.toMatch(/Mona|201099887766/);
    expect(stored).toContain('7d');
    await c.http().put(url).set(a).send({ layout: { ...layout(), dashboardId: 'other' }, revision: '1' }).expect(400);
    await c.http().put(url).set(a).send({ layout: { ...layout(), instances: [{ instanceId: 'a b' }] }, revision: '1' }).expect(400);
    await c.http().get('/api/v1/admin/dashboard-layouts/ops-admin').set(a).expect(400);
  });

  it('is for console staff only', async () => {
    await c.http().get(url).expect(401);
    await c.http().get(url).set(await as('patient_1', ['patient'])).expect(403);
    await c.http().get(url).set(await as('hr_1', ['hr'])).expect(403);
  });

  it('gives every signed-in person their own screen arrangement, apart from the console one', async () => {
    const mine = '/api/v1/me/preferences/dashboards/ops-admin?context=patient-app';
    const a = await as('person_a', ['patient']);
    await c.http().get(mine).expect(401);
    expect((await c.http().put(mine).set(a).send({ layout: layout(), revision: null }).expect(200)).body).toEqual({ ok: true, revision: '1' });
    expect((await c.http().get(mine).set(await as('person_b', ['patient'])).expect(200)).body).toEqual({ layout: null, revision: null });
    const staff = await as('person_a', ['ops_admin']);
    expect((await c.http().get(url.replace('console', 'patient-app')).set(staff).expect(200)).body.layout).toBeNull();
    expect((await c.http().put(mine).set(a).send({ layout: layout(), revision: null }).expect(200)).body).toMatchObject({ ok: false, conflict: true, revision: '1' });
  });
});
