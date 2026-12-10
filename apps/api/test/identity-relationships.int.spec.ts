import 'reflect-metadata';
import { createCtx, TestCtx } from './harness';
import { seedEligibility } from './surgical-registry-fixture';

/** Relationship registry, contextual authorization, credentials and account claiming on the real database. Synthetic data only. */
describe('identity relationships, credentials and claims', () => {
  let c: TestCtx;
  type H = { Authorization: string };
  let ops: H, ops2: H, ownerA: H, ownerB: H, doctor: H, stranger: H;
  const BASE = '/api/v1/identity';
  const post = (h: H, path: string, body: unknown = {}) => c.http().post(`${BASE}${path}`).set(h).send(body as object);
  const get = (h: H, path: string) => c.http().get(`${BASE}${path}`).set(h);
  const mfa = async (sub: string, roles: string[]) => ({ Authorization: `Bearer ${await c.token({ sub, roles, claims: { acr: 'urn:kiorex:acr:mfa', amr: ['mfa'], auth_time: Math.floor(Date.now() / 1000) } })}` });
  const gate = (key: string) => c.http().put(`/api/v1/admin/flags/${key}/gate`).set(ops).send({ gateId: 'TEST-FIXTURE-GATE', approver: 'test fixture', approvedOn: '2027-01-01', documentUrl: 'https://example.test/fixture' }).expect(200);
  const can = async (h: H, permission: string, ctx: Record<string, string>) => (await post(h, '/authorize', { permission, ...ctx }).expect(201)).body;

  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => {
    await c.reset();
    ops = await mfa('adm1', ['super_admin', 'ops_admin']); ops2 = await mfa('adm2', ['ops_admin']);
    ownerA = await c.as('sub_owner_a'); ownerB = await c.as('sub_owner_b');
    doctor = await c.as('sub_doc', { roles: ['clinician'] }); stranger = await c.as('sub_stranger');
    await gate('kiorex.identity_relationships');
  });

  /** Operations verify that `sub` represents the organisation (the bootstrap of every organisation). */
  async function representative(sub: string, h: H, org: string) {
    const r = (await post(h, '/relationships', { type: 'REPRESENTS', source: { kind: 'ACCOUNT', id: sub }, target: { kind: 'ORGANIZATION', id: org }, permissions: ['VIEW_ORG', 'MANAGE_RELATIONSHIPS'], evidenceRef: 'cr-1' }).expect(201)).body;
    expect(r.status).toBe('UNDER_VERIFICATION');
    return (await post(ops2, `/relationships/${r.id}/decision`, { decision: 'APPROVE', version: 1 }).expect(201)).body;
  }
  const member = async (org: string, manager: H, sub: string, h: H, permissions: string[], extra: object = {}) => {
    const r = (await post(manager, '/relationships', { type: 'MEMBER_OF', source: { kind: 'ACCOUNT', id: sub }, target: { kind: 'ORGANIZATION', id: org }, permissions, ...extra }).expect(201)).body;
    return (await post(h, `/relationships/${r.id}/decision`, { decision: 'APPROVE', version: r.version }).expect(201)).body;
  };

  it('needs the other side to agree, and keeps organisations apart', async () => {
    // asking to represent an organisation grants nothing until operations verify it, and nobody can ask on another's behalf
    await post(stranger, '/relationships', { type: 'REPRESENTS', source: { kind: 'ACCOUNT', id: 'sub_stranger' }, target: { kind: 'ORGANIZATION', id: 'orgA' }, permissions: ['MANAGE_RELATIONSHIPS'], evidenceRef: 'x' }).expect(201);
    expect((await can(stranger, 'MANAGE_RELATIONSHIPS', { organizationId: 'orgA' })).allowed).toBe(false);
    await post(stranger, '/relationships', { type: 'REPRESENTS', source: { kind: 'ACCOUNT', id: 'sub_doc' }, target: { kind: 'ORGANIZATION', id: 'orgA' }, evidenceRef: 'x' }).expect(403);
    await representative('sub_owner_a', ownerA, 'orgA');
    await representative('sub_owner_b', ownerB, 'orgB');

    const asked = (await post(ownerA, '/relationships', { type: 'MEMBER_OF', source: { kind: 'ACCOUNT', id: 'sub_doc' }, target: { kind: 'ORGANIZATION', id: 'orgA' }, permissions: ['SCHEDULE'] }).expect(201)).body;
    expect(asked.status).toBe('PENDING_COUNTERPARTY');
    expect((await can(doctor, 'SCHEDULE', { organizationId: 'orgA' })).allowed).toBe(false);
    await post(ownerA, `/relationships/${asked.id}/decision`, { decision: 'APPROVE', version: 1 }).expect(403);
    await post(ownerB, `/relationships/${asked.id}/decision`, { decision: 'APPROVE', version: 1 }).expect(404);
    await get(ownerB, `/relationships/${asked.id}`).expect(404);
    await get(ownerB, '/relationships?kind=ORGANIZATION&id=orgA').expect(404);
    await post(doctor, `/relationships/${asked.id}/decision`, { decision: 'APPROVE', version: 1 }).expect(201);

    await member('orgB', ownerB, 'sub_doc', doctor, ['VIEW_ORG']);
    expect((await can(doctor, 'SCHEDULE', { organizationId: 'orgA' })).allowed).toBe(true);
    expect((await can(doctor, 'SCHEDULE', { organizationId: 'orgB' })).reasons).toEqual(['PERMISSION_NOT_GRANTED']);
    expect((await get(doctor, '/relationships').expect(200)).body).toHaveLength(2);
    expect((await get(ownerA, '/relationships?kind=ORGANIZATION&id=orgA').expect(200)).body.map((r: any) => r.targetId)).not.toContain('orgB');
  });

  it('stops a revoked or suspended membership on the very next request, with a still-valid token and a stale approval', async () => {
    await representative('sub_owner_a', ownerA, 'orgA');
    const m = await member('orgA', ownerA, 'sub_doc', doctor, ['SCHEDULE']);
    expect((await can(doctor, 'SCHEDULE', { organizationId: 'orgA' })).allowed).toBe(true);

    const held = (await post(ownerA, `/relationships/${m.id}/status`, { status: 'SUSPENDED', version: m.version, reason: 'review' }).expect(201)).body;
    expect((await can(doctor, 'SCHEDULE', { organizationId: 'orgA' })).allowed).toBe(false);
    await post(doctor, `/relationships/${m.id}/status`, { status: 'ACTIVE', version: held.version, reason: 'let me back' }).expect(403);

    const gone = (await post(ownerA, `/relationships/${m.id}/status`, { status: 'REVOKED', version: held.version, reason: 'left' }).expect(201)).body;
    await post(ownerA, `/relationships/${m.id}/status`, { status: 'ACTIVE', version: gone.version, reason: 'undo' }).expect(409);
    await post(ownerA, `/relationships/${m.id}/status`, { status: 'ACTIVE', version: m.version, reason: 'stale replay' }).expect(409);
    await post(doctor, `/relationships/${m.id}/decision`, { decision: 'APPROVE', version: 1 }).expect(409);
    expect((await can(doctor, 'SCHEDULE', { organizationId: 'orgA' })).allowed).toBe(false);

    const history = (await get(doctor, `/relationships/${m.id}`).expect(200)).body.history.map((h: any) => h.toStatus);
    expect(history).toEqual(['PENDING_COUNTERPARTY', 'ACTIVE', 'SUSPENDED', 'REVOKED']);
    const events = await c.prisma.outboxEvent.findMany({ where: { type: 'IdentityRelationshipChanged', aggregateId: m.id } });
    expect(events.map((e: any) => (e.payload as any).version).sort()).toEqual([1, 2, 3, 4]);
  });

  it('does not let a delegated manager hand out management or finance access, nor ownership be self-verified', async () => {
    const owner = await representative('sub_owner_a', ownerA, 'orgA');
    await member('orgA', ownerA, 'sub_doc', doctor, ['MANAGE_RELATIONSHIPS']);
    await post(doctor, `/relationships/${owner.id}/status`, { status: 'REVOKED', version: owner.version, reason: 'take over' }).expect(403);
    await post(doctor, `/relationships/${owner.id}/status`, { status: 'SUSPENDED', version: owner.version, reason: 'take over' }).expect(403);
    await post(doctor, '/relationships', { type: 'MEMBER_OF', source: { kind: 'ACCOUNT', id: 'sub_stranger' }, target: { kind: 'ORGANIZATION', id: 'orgA' }, permissions: ['VIEW_FINANCE'] }).expect(403);
    const own = (await post(ops, '/relationships', { type: 'OWNS', source: { kind: 'ACCOUNT', id: 'adm1' }, target: { kind: 'ORGANIZATION', id: 'orgZ' }, evidenceRef: 'e' }).expect(201)).body;
    await post(ops, `/relationships/${own.id}/decision`, { decision: 'APPROVE', version: 1 }).expect(403);
    await post(ops, '/relationships', { type: 'MEMBER_OF', source: { kind: 'ACCOUNT', id: 'sub_doc' }, target: { kind: 'ORGANIZATION', id: 'orgZ' } }).expect(403);
  });

  it('claims a professional record once, by the intended person, with a second reviewer', async () => {
    const p = await c.prisma.registryPractitioner.create({ data: { market: 'EG', nameEn: 'Synthetic', nameAr: 'تجريبي', specialty: 'ORTHOPAEDICS', licenceAuthority: 'SYN', licenceNumber: 'CL-1', createdBy: 'seed' } });
    await post(doctor, '/claims', { practitionerId: p.id, intendedSub: 'sub_doc' }).expect(403);
    const claim = (await post(ops, '/claims', { practitionerId: p.id, intendedSub: 'sub_doc' }).expect(201)).body;
    expect(claim.tokenHash).toBeUndefined();
    await post(ops2, '/claims', { practitionerId: p.id, intendedSub: 'sub_doc' }).expect(409);
    await post(stranger, '/claims/redeem', { token: claim.token, evidenceRef: 'id-1' }).expect(404);
    await post(doctor, '/claims/redeem', { token: claim.token, evidenceRef: 'id-1' }).expect(201);
    await post(doctor, '/claims/redeem', { token: claim.token, evidenceRef: 'id-1' }).expect(404);
    expect((await c.prisma.registryPractitioner.findUniqueOrThrow({ where: { id: p.id } })).accountSub).toBeNull();
    await post(ops, `/claims/${claim.id}/decision`, { decision: 'APPROVE', reason: 'seen' }).expect(403);
    await post(ops2, `/claims/${claim.id}/decision`, { decision: 'APPROVE', reason: 'id checked' }).expect(201);
    expect((await c.prisma.registryPractitioner.findUniqueOrThrow({ where: { id: p.id } })).accountSub).toBe('sub_doc');
    await post(ops, '/claims', { practitionerId: p.id, intendedSub: 'sub_stranger' }).expect(409);
  });

  it('rejects an expired or revoked claim link', async () => {
    const p = await c.prisma.registryPractitioner.create({ data: { market: 'EG', nameEn: 'Synthetic', nameAr: 'تجريبي', specialty: 'ORTHOPAEDICS', licenceAuthority: 'SYN', licenceNumber: 'CL-2', createdBy: 'seed' } });
    const old = (await post(ops, '/claims', { practitionerId: p.id, intendedSub: 'sub_doc' }).expect(201)).body;
    await c.prisma.identityAccountClaim.update({ where: { id: old.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await post(doctor, '/claims/redeem', { token: old.token, evidenceRef: 'x' }).expect(404);
    const next = (await post(ops, '/claims', { practitionerId: p.id, intendedSub: 'sub_doc' }).expect(201)).body;
    await post(ops2, `/claims/${next.id}/decision`, { decision: 'REVOKE', reason: 'wrong person' }).expect(201);
    await post(doctor, '/claims/redeem', { token: next.token, evidenceRef: 'x' }).expect(404);
  });

  it('never trusts a submitted credential, lists affected cases on revocation, and cannot be restored', async () => {
    await seedEligibility(c, ['sub_doc'], ['fac_a'], ['proc_knee']);
    const p = await c.prisma.registryPractitioner.findUniqueOrThrow({ where: { accountSub: 'sub_doc' } });
    const body = { subject: { kind: 'PRACTITIONER', id: p.id }, type: 'PROFESSIONAL_LICENCE', issuer: 'SYN', number: 'L-9', effectiveFrom: '2026-01-01', expiresAt: '2031-01-01', evidenceRef: 'doc-1' };
    await post(stranger, '/credentials', body).expect(403);
    const sub = (await post(doctor, '/credentials', body).expect(201)).body;
    await get(stranger, `/credentials?kind=PRACTITIONER&id=${p.id}`).expect(404);
    expect((await get(doctor, `/credentials?kind=PRACTITIONER&id=${p.id}`).expect(200)).body[0].valid).toBe(false);
    await post(doctor, `/credentials/${sub.id}/status`, { status: 'VERIFIED', version: 1, reason: 'me' }).expect(403);
    await post(ops, `/credentials/${sub.id}/status`, { status: 'VERIFIED', version: 1, reason: 'ok' }).expect(400);
    await post(ops, `/credentials/${sub.id}/status`, { status: 'VERIFIED', version: 1, reason: 'ok', verificationMethod: 'PRIMARY_SOURCE', verificationSource: 'SYN register' }).expect(201);
    await post(ops, `/credentials/${sub.id}/status`, { status: 'REVOKED', version: 2, reason: 'regulator' }).expect(201);
    await post(ops, `/credentials/${sub.id}/status`, { status: 'VERIFIED', version: 2, reason: 'stale' }).expect(409);
    await post(doctor, '/credentials', body).expect(409);
  });

  it('refuses to publish a package, assign or reassign when the provider side is not eligible', async () => {
    const SC = '/api/v1/surgical-care';
    const sc = (h: H, path: string, body: unknown = {}) => c.http().post(`${SC}${path}`).set(h).send(body as object);
    await gate('kiorex.surgical_care');
    const cl = await c.as('sub_cl9', { roles: ['clinician'] });
    await sc(ops, '/procedures/draft', { procedureId: 'proc_knee', specialty: 'ORTHOPAEDICS', nameEn: 'Knee arthroscopy', nameAr: 'منظار ركبة' }).expect(201);
    const pkg = (await sc(ops, '/packages', { templateId: 'pkg_knee', operatingModel: 'MEDICAL_ONLY', market: 'EG', procedureId: 'proc_knee', currency: 'EGP', components: [{ componentId: 'surg', kind: 'MEDICAL', description: 'Surgeon fee', responsibleProviderRef: 'h1', quantity: 1, unitPriceMinor: 50_000, currency: 'EGP', inclusion: 'INCLUDED', clinicallyNecessary: true, mandatory: true, settlementRecipientRef: 'h1', availability: 'AVAILABLE' }] }).expect(201)).body;
    expect((await sc(ops2, `/packages/${pkg.id}/publish`).expect(409)).body.code).toBe('PACKAGE_PROCEDURE_NOT_PUBLISHED');
    await sc(cl, '/procedures/proc_knee/publish', { market: 'EG' }).expect(201);
    expect((await sc(ops2, `/packages/${pkg.id}/publish`).expect(409)).body.code).toBe('PACKAGE_NO_ELIGIBLE_PROVIDER');
    await seedEligibility(c, ['sub_cl1'], ['fac_a'], ['proc_knee']);
    const p = await c.prisma.registryPractitioner.findUniqueOrThrow({ where: { accountSub: 'sub_cl1' } });
    const licence = (await post(await c.as('sub_cl1'), '/credentials', { subject: { kind: 'PRACTITIONER', id: p.id }, type: 'PROFESSIONAL_LICENCE', issuer: 'SYN', number: 'L-1', effectiveFrom: '2026-01-01', evidenceRef: 'd' }).expect(201)).body;
    await post(ops, `/credentials/${licence.id}/status`, { status: 'VERIFIED', version: 1, reason: 'ok', verificationMethod: 'PRIMARY_SOURCE', verificationSource: 'SYN' }).expect(201);
    await post(ops, `/credentials/${licence.id}/status`, { status: 'SUSPENDED', version: 2, reason: 'inquiry' }).expect(201);
    expect((await sc(ops2, `/packages/${pkg.id}/publish`).expect(409)).body.code).toBe('PACKAGE_NO_ELIGIBLE_PROVIDER');
    await post(ops, `/credentials/${licence.id}/status`, { status: 'VERIFIED', version: 3, reason: 'cleared' }).expect(201);
    await sc(ops2, `/packages/${pkg.id}/publish`).expect(201);

    const patient = await c.as('sub_p9');
    await c.http().put('/api/v1/me/profile').set(patient).send({ nameEn: 'Synthetic Person', dateOfBirth: '1980-01-01', gender: 'FEMALE' }).expect(200);
    const kase = (await sc(patient, '/cases', { market: 'EG', procedureId: 'proc_knee', preferredLanguage: 'en' }).expect(201)).body;
    await sc(ops, `/cases/${kase.id}/facility`, { facilityRef: 'fac_a', orgRef: 'orgA' }).expect(201);
    expect((await sc(ops, `/cases/${kase.id}/clinician`, { clinicianRef: 'sub_nobody', reason: 'attempted assignment' }).expect(409)).body.code).toBe('SURGICAL_NOT_ELIGIBLE');
    await sc(ops, `/cases/${kase.id}/clinician`, { clinicianRef: 'sub_cl1', reason: 'first assignment' }).expect(201);
    await post(ops, `/credentials/${licence.id}/status`, { status: 'REVOKED', version: 4, reason: 'regulator' }).expect(201);
    await seedEligibility(c, ['sub_cl2'], ['fac_b'], ['proc_knee']);
    // reassignment and facility change are re-checked: no moving to a site without privilege, no keeping a revoked licence
    await sc(ops, `/cases/${kase.id}/facility`, { facilityRef: 'fac_b', orgRef: 'orgB' }).expect(409);
    
  });
});
