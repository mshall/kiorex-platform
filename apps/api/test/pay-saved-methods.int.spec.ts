import { createCtx, TestCtx } from './harness';
import { SyntheticPspAdapter } from '../src/pay/orchestration/adapter-registry';
import { PayOrchestratorService } from '../src/pay/orchestration/pay-orchestrator.service';
import { GrowthConfigService } from '../src/growth/growth-public';
import { ALL_SANDBOX, activate, API, baseDoc, signed } from './pay-orchestration-fixtures';

/** WS2 G4 (orchestration side), SIMULATED: saved-method charges are provider-account bound, never failed over, MIT needs consent. No vendor token API is verified yet. */
describe('Kiorly Pay saved methods (G4)', () => {
  let c: TestCtx;
  const P = 'kiorly-clinic';
  beforeAll(async () => { process.env.KX_PAY_ORCHESTRATION = 'true'; process.env.GROWTH_CONFIG_DAILY_VERSION_BUDGET = '50'; c = await createCtx(); });
  afterAll(async () => { delete process.env.KX_PAY_ORCHESTRATION; await c.close(); });
  beforeEach(async () => { await c.reset(); SyntheticPspAdapter.reset(); c.get(GrowthConfigService).invalidate(); });
  const docWithTokens = () => { const d = baseDoc(); d.providerAccounts[1].capabilities.push({ capability: 'TOKEN_CHARGE', methods: ['card'], layers: { ...ALL_SANDBOX } }); return d; };
  const charge = (id: string, initiator: 'CIT' | 'MIT', idem: string, ownerRef = 'pt_ref_1', amountMinor = 25000) => signed(c, P, 'POST', `${API}/saved-methods/${id}/charges`, { orgId: 'org_1', ownerRef, amount: { amountMinor, currency: 'EGP' }, initiator, subject: { type: 'subscription', id: 'sub_renew_1' } }, idem);

  it('CIT charges once per key, posts the capture, lists without the token; MIT without consent is refused; revoked tokens cannot be charged', async () => {
    await activate(c, docWithTokens());
    const orch = c.get(PayOrchestratorService);
    const t = await orch.registerToken({ ownerKind: 'PATIENT', ownerRef: 'pt_ref_1', providerAccountId: 'acct_synth_eg', providerTokenRef: 'syn_token_abc', brand: 'VISA', last4: '4242' });
    const r = await charge(t.id, 'CIT', 'token-charge-0001').expect(201);
    expect(r.body).toMatchObject({ status: 'SUCCEEDED', attempts: [{ operation: 'TOKEN_CHARGE', state: 'SUCCEEDED' }] });
    expect((await charge(t.id, 'CIT', 'token-charge-0001').expect(201)).body.id).toBe(r.body.id); // idempotent
    expect(SyntheticPspAdapter.calls.filter((x) => x.op === 'token_charge')).toHaveLength(1);
    expect(await c.prisma.ledgerTx.count({ where: { idempotencyKey: `capture:${r.body.id}` } })).toBe(1);
    const list = await signed(c, P, 'GET', `${API}/saved-methods?orgId=org_1&ownerRef=pt_ref_1`).expect(200);
    expect(list.body.savedMethods[0]).toMatchObject({ brand: 'VISA', last4: '4242', mitAllowed: false });
    expect(JSON.stringify(list.body)).not.toContain('syn_token_abc');
    expect((await charge(t.id, 'MIT', 'token-charge-0002').expect(409)).body.code).toBe('MIT_CONSENT_MISSING');
    expect((await charge(t.id, 'CIT', 'token-charge-0003', 'pt_other').expect(404)).body.code).toBe('SAVED_METHOD_NOT_FOUND');
    await signed(c, P, 'POST', `${API}/saved-methods/${t.id}/revoke`, { orgId: 'org_1', ownerRef: 'pt_ref_1' }).expect(200);
    expect((await charge(t.id, 'CIT', 'token-charge-0004').expect(409)).body.code).toBe('SAVED_METHOD_NOT_ACTIVE');
  });

  it('MIT with consent works; an unknown outcome stays UNKNOWN with no other provider tried; a provider account without TOKEN_CHARGE refuses', async () => {
    await activate(c, docWithTokens());
    const orch = c.get(PayOrchestratorService);
    const t = await orch.registerToken({ ownerKind: 'ORGANISATION', ownerRef: 'org_1', providerAccountId: 'acct_synth_eg', providerTokenRef: 'syn_token_org', mitConsentRef: 'consent:org_1:2026-12-03' });
    expect((await charge(t.id, 'MIT', 'mit-charge-0001', 'org_1').expect(201)).body.status).toBe('SUCCEEDED');
    SyntheticPspAdapter.script.set('acct_synth_eg', ['timeout']);
    const u = await charge(t.id, 'MIT', 'mit-charge-0002', 'org_1').expect(201);
    expect(u.body).toMatchObject({ status: 'UNKNOWN', attempts: [{ state: 'UNKNOWN', failureClass: 'UNKNOWN' }] });
    expect(SyntheticPspAdapter.calls.filter((x) => x.account !== 'acct_synth_eg')).toHaveLength(0);
    const pm = await orch.registerToken({ ownerKind: 'PATIENT', ownerRef: 'pt_2', providerAccountId: 'acct_paymob_eg', providerTokenRef: 'pm_tok_1' });
    expect((await charge(pm.id, 'CIT', 'pm-charge-0001', 'pt_2').expect(409)).body.code).toBe('CAPABILITY_NOT_AVAILABLE');
    await expect(c.prisma.paymentMethodToken.create({ data: { id: 'pmt_bad', ownerKind: 'PATIENT', ownerRef: 'x', providerAccountId: 'acct_synth_eg', providerTokenRef: 'y', mitAllowed: true } })).rejects.toThrow(/mit_needs_consent/);
  });
});
