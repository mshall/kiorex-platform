import { signControlPlaneRequest } from '@kiorex/contracts';
import { createCtx, TestCtx } from './harness';

/** ADR-101 step 7: template and sender-profile maker-checker; a product's own template key becomes usable once approved; the ops views never show contact data. */
describe('ADR-101 comms admin: templates, sender profiles, ops view', () => {
  let c: TestCtx; let A: Record<string, string>; let B: Record<string, string>; let ops: Record<string, string>;
  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => {
    await c.reset();
    A = await c.as('sa_a', { roles: ['super_admin'] }); B = await c.as('sa_b', { roles: ['super_admin'] }); ops = await c.as('ops_1', { roles: ['ops_admin'] });
    await c.prisma.commsProductConfig.create({ data: { product: 'kiorly-dental', orgIds: ['org_d'] } });
    await c.prisma.flagGateEvidence.create({ data: { flagKey: 'kiorex.comms_ingress', gateId: 'TEST-FIXTURE', approver: 'test fixture', approvedOn: new Date(), documentUrl: 'https://dev.invalid/fixture', recordedBy: 'TEST_FIXTURE' } }); c.flags.invalidate();
  });
  const BASE = '/api/v1/admin/comms';
  const tpl = (over: Record<string, unknown> = {}) => ({ key: 'dental.appointment_reminder', purposes: ['APPOINTMENT_REMINDER'], variables: { appointmentId: 'linkToken', time: 'time' }, required: ['time'], textEn: 'Your dental visit is at {time}. Details in the app.', textAr: 'موعد الأسنان الساعة {time}. التفاصيل في التطبيق.', subjectEn: 'Dental visit', subjectAr: 'موعد الأسنان', ...over });
  const send = (body: Record<string, unknown>) => {
    const path = '/api/v1/comms/v1/requests'; const raw = JSON.stringify(body);
    const s = signControlPlaneRequest({ productKey: 'ff_kiorly-dental_dev', productSecret: 'ff_dev_secret_change_me', method: 'POST', path, body: raw } as any);
    return c.http().post(path).set(s.headers).set('Idempotency-Key', String(body.idempotencyKey)).set('content-type', 'application/json').send(raw);
  };
  const req = { idempotencyKey: 'dental:rem:apt_1', orgId: 'org_d', purpose: 'APPOINTMENT_REMINDER', templateKey: 'dental.appointment_reminder', locale: 'en', recipient: { ref: 'pat_d', kind: 'PATIENT', phone: '+201000004444' }, variables: { appointmentId: 'apt_00000001', time: '10:00' }, consent: { basis: 'TRANSACTIONAL' } };

  it('a product template is proposed, refused when invalid, approved only by a different super admin, and then used for real sends', async () => {
    expect((await send(req).expect(422)).body.code).toBe('TEMPLATE_VARIABLE_NOT_ALLOWED'); // the built-in template has other variables
    await c.http().post(`${BASE}/templates`).set(ops).send(tpl()).expect(403);
    expect((await c.http().post(`${BASE}/templates`).set(A).send(tpl({ variables: { patientName: 'orgName' } })).expect(422)).body.code).toBe('VALIDATION_FAILED'); // personal-looking key
    expect((await c.http().post(`${BASE}/templates`).set(A).send(tpl({ textEn: 'At {time} with {doctor}' })).expect(422)).body.code).toBe('TEMPLATE_VARIABLE_NOT_ALLOWED');
    expect((await c.http().post(`${BASE}/templates`).set(A).send(tpl({ textEn: 'Your HbA1c 9.1 mg/dl diabetes check at {time}' })).expect(422)).body.code).toBe('PHI_NOT_ALLOWED');
    const p = (await c.http().post(`${BASE}/templates`).set(A).send(tpl()).expect(201)).body;
    expect(p).toMatchObject({ status: 'PENDING', version: 2 });
    expect((await c.http().post(`${BASE}/templates/${p.id}/decision`).set(A).send({ decision: 'APPROVE' }).expect(403)).body.code).toBe('TWO_PERSON_RULE');
    expect((await send(req).expect(422)).body.code).toBe('TEMPLATE_VARIABLE_NOT_ALLOWED'); // still pending
    await c.http().post(`${BASE}/templates/${p.id}/decision`).set(B).send({ decision: 'APPROVE' }).expect(200);
    expect((await send(req).expect(202)).body.status).toBe('ACCEPTED');
    const log = await c.prisma.messageLog.findFirstOrThrow({ where: { templateId: 'dental.appointment_reminder' } });
    expect(log.body).toBe('Your dental visit is at 10:00. Details in the app.'); // mock mode keeps the rendered body
    const p2 = (await c.http().post(`${BASE}/templates`).set(A).send(tpl({ textEn: 'Visit at {time}.' })).expect(201)).body;
    await c.http().post(`${BASE}/templates/${p2.id}/decision`).set(B).send({ decision: 'REJECT' }).expect(400); // reason required
    await c.http().post(`${BASE}/templates/${p2.id}/decision`).set(B).send({ decision: 'REJECT', note: 'wording' }).expect(200);
    expect((await c.http().get(`${BASE}/templates?key=dental.appointment_reminder`).set(ops).expect(200)).body.map((x: any) => x.status).sort()).toEqual(['ACTIVE', 'REJECTED']);
    expect(await c.prisma.auditLog.count({ where: { action: { in: ['comms.template_proposed', 'comms.template_approved', 'comms.template_rejected'] } } })).toBe(4);
  });

  it('sender profiles: validated, two-person approval, one ACTIVE per organisation and market', async () => {
    expect((await c.http().post(`${BASE}/senders`).set(A).send({ orgId: 'org_d', emailFromName: 'Evil <x@y>' }).expect(422)).body.code).toBe('VALIDATION_FAILED');
    const s1 = (await c.http().post(`${BASE}/senders`).set(A).send({ orgId: 'org_d', emailFromName: 'Nile Dental via Kiorly', replyTo: 'front@niledental.test', smsSenderId: 'NileDental' }).expect(201)).body;
    await c.http().post(`${BASE}/senders/${s1.id}/decision`).set(A).send({ decision: 'APPROVE' }).expect(403);
    await c.http().post(`${BASE}/senders/${s1.id}/decision`).set(B).send({ decision: 'APPROVE' }).expect(200);
    const s2 = (await c.http().post(`${BASE}/senders`).set(B).send({ orgId: 'org_d', emailFromName: 'Nile Dental' }).expect(201)).body;
    await c.http().post(`${BASE}/senders/${s2.id}/decision`).set(A).send({ decision: 'APPROVE' }).expect(200);
    const all = (await c.http().get(`${BASE}/senders?orgId=org_d`).set(ops).expect(200)).body;
    expect(all.filter((x: any) => x.status === 'ACTIVE')).toHaveLength(1);
  });

  it('ops view lists communications without contact data; shadow parity counts what would be sent and what is suppressed', async () => {
    const p = (await c.http().post(`${BASE}/templates`).set(A).send(tpl()).expect(201)).body;
    await c.http().post(`${BASE}/templates/${p.id}/decision`).set(B).send({ decision: 'APPROVE' }).expect(200);
    await send({ ...req, idempotencyKey: 'dental:shadow:1', dryRun: true }).expect(202);
    await send({ ...req, idempotencyKey: 'dental:shadow:2', dryRun: true, dedupe: { key: 'x', windowSeconds: 60 } }).expect(202);
    await send({ ...req, idempotencyKey: 'dental:shadow:3', dryRun: true, dedupe: { key: 'x', windowSeconds: 60 } }).expect(202);
    const list = (await c.http().get(`${BASE}/communications?product=kiorly-dental`).set(ops).expect(200)).body;
    expect(list).toHaveLength(3); expect(JSON.stringify(list)).not.toMatch(/\+20100|10:00|apt_0000/);
    const from = new Date(Date.now() - 3600_000).toISOString(); const to = new Date(Date.now() + 3600_000).toISOString();
    const par = (await c.http().get(`${BASE}/shadow-parity?product=kiorly-dental&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).set(ops).expect(200)).body;
    expect(par.purposes).toEqual([{ purpose: 'APPOINTMENT_REMINDER', total: 3, wouldSend: 2, suppressed: { DEDUPED: 1 } }]);
    await c.http().get(`${BASE}/communications`).set(await c.as('p1')).expect(403);
  });
});
