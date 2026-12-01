import { generateKeyPairSync } from 'node:crypto';
import { pushFamily as fam } from './push';
import { build, fakeRuntime, run, T1 } from '../../testing/harness';

const sa = JSON.stringify({ project_id: 'kx-test', client_email: 'svc@kx-test.iam.example.test', private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() });
const base = { idempotencyKey: 'k1', title: 'Appointment', body: 'Your visit is tomorrow' };
const OAUTH = { url: 'oauth2', reply: { json: { access_token: 'fake-at', expires_in: 3600 } } };

describe('push family (FIXTURE_TESTED)', () => {
  it('fcm: OAuth then messages:send; 200 name = accepted; UNREGISTERED = dead token as DATA; 503 is retryable; 403 is auth', async () => {
    const mk = (reply: object) => build(fam.vendors.fcm, { serviceAccountJson: sa, projectId: 'kx-test' }, [OAUTH, { url: '/v1/projects/kx-test/messages:send', reply }]);
    const ok = mk({ json: { name: 'projects/kx-test/messages/0:123' } });
    expect(await ok.adapter.send({ ...base, token: 'devicetoken-abc' })).toEqual({ accepted: true, providerRef: 'projects/kx-test/messages/0:123' });
    expect(ok.ft.last().headers.authorization).toBe('Bearer fake-at'); expect(JSON.parse(ok.ft.last().body!).message.token).toBe('devicetoken-abc');
    expect(await mk({ status: 404, json: { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } } }).adapter.send({ ...base, token: 't-dead' })).toEqual({ accepted: false, invalidToken: true });
    await expect(mk({ status: 503, json: {} }).adapter.send({ ...base, token: 't1' })).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE', retryable: true });
    await expect(mk({ status: 403, json: { error: { status: 'PERMISSION_DENIED' } } }).adapter.send({ ...base, token: 't1' })).rejects.toMatchObject({ code: 'UNAUTHORIZED', retryable: false });
    await expect(mk({ json: {} }).adapter.send({ ...base, title: ' ', token: 't1' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
  });
  it('expo: ticket ok and DeviceNotRegistered', async () => {
    const mk = (json: unknown) => build(fam.vendors.expo, { accessToken: 'fake-expo' }, [{ url: 'exp.host', reply: { json } }]);
    expect(await mk({ data: [{ status: 'ok', id: 'tkt-1' }] }).adapter.send({ ...base, token: 'ExponentPushToken[abc]' })).toEqual({ accepted: true, providerRef: 'tkt-1' });
    expect(await mk({ data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }] }).adapter.send({ ...base, token: 'ExponentPushToken[abc]' })).toEqual({ accepted: false, invalidToken: true });
  });
  it('apns: HTTP/2 request is built with the provider token and topic; 410 is a dead token; 500 retryable', async () => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }); const p8 = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const seen: any[] = []; const mk = (status: number, body = '') => build(fam.vendors.apns, { keyP8: p8, keyId: 'ABCDE12345', teamId: 'TEAM123456', bundleId: 'com.example.app' }, [], 'sandbox', undefined, async (r) => { seen.push(r); return { status, headers: { 'apns-id': 'apns-1' }, body }; });
    const tok = 'a'.repeat(64);
    expect(await mk(200).adapter.send({ ...base, token: tok })).toEqual({ accepted: true, providerRef: 'apns-1' });
    expect(seen[0]).toMatchObject({ host: 'api.sandbox.push.apple.com', path: `/3/device/${tok}` }); expect(seen[0].headers['apns-topic']).toBe('com.example.app'); expect(seen[0].headers.authorization).toMatch(/^bearer /);
    expect(await mk(410, '{"reason":"Unregistered"}').adapter.send({ ...base, token: tok })).toEqual({ accepted: false, invalidToken: true });
    await expect(mk(500, '{"reason":"InternalServerError"}').adapter.send({ ...base, token: tok })).rejects.toMatchObject({ retryable: true });
    expect(await mk(200).adapter.send({ ...base, token: 'short' })).toEqual({ accepted: false, invalidToken: true });
  });
  it('fixture scenarios and the runtime: idempotent, SIMULATED, flaky retried, timeout exhausted', async () => {
    const rt = fakeRuntime(); const a = fam.fixture.build({} as never);
    const r = await run(rt, fam, fam.fixture, a, 'simulated', T1, 'send', base, () => a.send({ ...base, token: 'tok' })); expect(r).toMatchObject({ provenance: 'SIMULATED', value: { accepted: true } });
    await expect(run(rt, fam, fam.fixture, a, 'simulated', T1, 'send', base, () => a.send({ ...base, token: 'tok' }))).rejects.toMatchObject({ code: 'DUPLICATE_REQUEST' });
    expect((await run(rt, fam, fam.fixture, a, 'simulated', T1, 'send', { idempotencyKey: 'k2' }, () => a.send({ ...base, idempotencyKey: 'k2', token: 'x#flaky' }))).attempts).toBe(2);
    await expect(run(rt, fam, fam.fixture, a, 'simulated', T1, 'send', { idempotencyKey: 'k3' }, () => a.send({ ...base, idempotencyKey: 'k3', token: 'x#timeout' }))).rejects.toMatchObject({ code: 'TIMEOUT', attempts: 3 });
    expect(await a.send({ ...base, token: 'x#decline' })).toEqual({ accepted: false, invalidToken: true });
  });
});
