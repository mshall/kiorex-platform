import { createCtx, TestCtx } from './harness';
import { resetLeadSubmissionLimits } from '../src/leads/leads.service';

/** Depth Master 07: a short demo inquiry is not a registration. It collects no facility name or licence, and it cannot start onboarding or publication until a person converts it. */
const PUB = '/api/v1/public/leads';
const ADM = '/api/v1/admin/leads';
const ONB = '/api/v1/admin/lead-onboarding';
let n = 0;
const key = () => `demo_${Date.now().toString(36)}_${++n}_abcd`;
const phone = () => `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
const demo = (over: object = {}) => ({ source: 'kiorly-site', env: 'test', intent: 'DEMO', providerType: 'CLINIC', contactName: 'Dr Demo Contact', phone: phone(), locale: 'ar', consent: { accepted: true, textVersion: 'draft-2' }, ...over });

describe('short demo inquiry versus join request (leads)', () => {
  let c: TestCtx; let ops: { Authorization: string }; let sup: { Authorization: string }; let patient: { Authorization: string };
  const post = (b: object) => c.http().post(PUB).set('Idempotency-Key', key()).send(b);
  beforeAll(async () => {
    c = await createCtx();
    const off = { roundRobin: { enabled: false, eligibleSubs: [], activeWithinDays: 30 }, reminders: { enabled: false, remindAfterWorkingHours: 4, escalateAfterWorkingHours: 8 }, workWeek: { days: [0, 1, 2, 3, 4], startHour: 9, endHour: 17 } };
    await c.prisma.leadSetting.upsert({ where: { key: 'routing' }, create: { key: 'routing', version: 1, value: off }, update: { value: off } });
    ops = await c.as('ops_d', { roles: ['ops_admin'] }); sup = await c.as('sup_d', { roles: ['super_admin'] }); patient = await c.as('pat_d', { roles: ['patient'] });
  });
  afterAll(async () => { await c.prisma.leadOnboardingRequest.deleteMany({}); await c.prisma.lead.deleteMany({}); await c.prisma.leadSetting.deleteMany({ where: { key: 'routing' } }); await c.prisma.leadRoutingState.deleteMany({}); await c.prisma.opsStaffContact.deleteMany({}); await c.close(); });
  beforeEach(async () => { await resetLeadSubmissionLimits(); for (const k of ['LEADS_RATE_IP_PER_10MIN', 'LEADS_RATE_IP_PER_DAY', 'LEADS_RATE_PHONE_PER_DAY', 'LEADS_RATE_INVALID_PER_10MIN', 'LEADS_RATE_GLOBAL_PER_HOUR']) delete process.env[k]; });

  it('accepts a short inquiry with a contact, a phone, a product and consent, stored with intent DEMO and an encrypted phone', async () => {
    const b = demo(); const r = await post(b).expect(201);
    expect(r.body).toMatchObject({ status: 'RECEIVED' });
    const row = await c.prisma.lead.findFirstOrThrow({ where: { ref: r.body.reference } });
    expect(row).toMatchObject({ intent: 'DEMO', status: 'NEW', mode: 'STANDALONE', legalName: '', licencesEnc: null });
    expect(JSON.stringify(row)).not.toContain(b.phone);
  });

  it('refuses licences on an inquiry and an unknown intent; a join request still needs its facility', async () => {
    const lic = await post(demo({ licences: { facilityLicence: 'FL-1' } })).expect(400); expect(lic.body.fields ?? lic.body.details?.fields).toMatchObject({ licences: 'not_allowed' });
    await post(demo({ intent: 'TRIAL' })).expect(400);
    await post(demo({ intent: 'JOIN' })).expect(400);
  });

  it('ops can list inquiries apart from join requests, and the CSV export says which is which', async () => {
    await post(demo()).expect(201);
    const full = { ...demo({ intent: 'JOIN' }), legalName: 'Full Request Clinic LLC', mode: 'CONNECTED', modules: ['CLINIC'] };
    await post(full).expect(201);
    const only = (await c.http().get(`${ADM}?intent=DEMO`).set(ops).expect(200)).body.items;
    expect(only.length).toBeGreaterThan(0); expect(only.every((x: any) => x.intent === 'DEMO')).toBe(true);
    const joins = (await c.http().get(`${ADM}?intent=JOIN`).set(ops).expect(200)).body.items; expect(joins.every((x: any) => x.intent === 'JOIN')).toBe(true);
    await c.http().get(`${ADM}?intent=BOGUS`).set(ops).expect(400);
    const csv = (await c.http().get(`${ADM}/export.csv`).set(ops).expect(200)).text; expect(csv.split('\n')[0]).toContain('status,intent,mode');
  });

  it('an inquiry cannot enter onboarding or be won, and no onboarding draft exists for it; the earlier statuses still work', async () => {
    const ref = (await post(demo()).expect(201)).body.reference; const id = (await c.prisma.lead.findFirstOrThrow({ where: { ref } })).id;
    await c.http().patch(`${ADM}/${id}`).set(ops).send({ status: 'CONTACTED' }).expect(200);
    await c.http().patch(`${ADM}/${id}`).set(ops).send({ status: 'QUALIFIED' }).expect(200);
    const blocked = await c.http().patch(`${ADM}/${id}`).set(ops).send({ status: 'ONBOARDING' }).expect(409);
    expect(JSON.stringify(blocked.body)).toContain('DEMO_INQUIRY_NOT_CONVERTED');
    expect(await c.prisma.leadOnboardingRequest.count({ where: { leadId: id } })).toBe(0);
    const draft = await c.http().post(`${ONB}/by-lead/${id}`).set(ops).expect(409); expect(JSON.stringify(draft.body)).toContain('DEMO_INQUIRY_NOT_CONVERTED');
    expect((await c.prisma.lead.findUniqueOrThrow({ where: { id } })).status).toBe('QUALIFIED');
  });

  it('a person converts it to a join request (recorded); only DEMO to JOIN is possible; then onboarding works', async () => {
    const ref = (await post(demo()).expect(201)).body.reference; const id = (await c.prisma.lead.findFirstOrThrow({ where: { ref } })).id;
    await c.http().patch(`${ADM}/${id}`).set(ops).send({ status: 'CONTACTED' }).expect(200);
    await c.http().patch(`${ADM}/${id}`).set(ops).send({ status: 'QUALIFIED' }).expect(200);
    await c.http().patch(`${ADM}/${id}`).set(ops).send({ intent: 'DEMO' }).expect(200); // same value: no change
    await c.http().patch(`${ADM}/${id}`).set(ops).send({ intent: 'JOIN', status: 'ONBOARDING' }).expect(200);
    const row = await c.prisma.lead.findUniqueOrThrow({ where: { id } }); expect(row).toMatchObject({ intent: 'JOIN', status: 'ONBOARDING' });
    const kinds = (await c.prisma.leadEvent.findMany({ where: { leadId: id } })).map((e) => e.kind); expect(kinds).toContain('CONVERTED');
    await c.http().patch(`${ADM}/${id}`).set(ops).send({ intent: 'DEMO' }).expect(409); // never silently back
    await c.http().patch(`${ADM}/${id}`).set(ops).send({ intent: 'SOMETHING' }).expect(409);
  });

  it('the admin routes stay closed to a patient token and to no token', async () => {
    await c.http().get(`${ADM}?intent=DEMO`).expect(401);
    await c.http().get(`${ADM}?intent=DEMO`).set(patient).expect(403);
    void sup;
  });
});
