import { ApnsSender, isApnsToken } from '../../../common/providers/vendors/apns';
import { PushSender, type PushOutcome } from '../../../common/providers/vendors/push';
import { adapterMeta, type AdapterDef, type BuildCtx, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { transportAsFetch } from '../../core/transport';
import { ProviderCallError, type Idem, type ProviderPort } from '../../core/types';

/**
 * Push port. Title and body are PHI-scanned upstream (the notification layer); `data` is the closed allow-list of the existing push sender (ids and a deep link). A dead token is a BUSINESS outcome
 * (`invalidToken: true`, the caller revokes it), not an error. Silent pushes are refused.
 */
export interface PushSendInput extends Idem { token: string; title: string; body: string; data?: Record<string, unknown>; badge?: number; ttlSeconds?: number; collapseId?: string }
export interface PushSendResult { accepted: boolean; providerRef?: string; invalidToken?: boolean }
export interface PushPort extends ProviderPort { send(i: PushSendInput): Promise<PushSendResult> }

function toResult(o: PushOutcome): PushSendResult {
  if (o.ok) return { accepted: true, providerRef: o.providerRef };
  if (o.invalidToken) return { accepted: false, invalidToken: true };
  if (o.authFailed) throw new ProviderCallError('UNAUTHORIZED', false);
  if (o.retryable) throw new ProviderCallError('PROVIDER_UNAVAILABLE', true);
  if (o.error === 'PUSH_SILENT_REFUSED') throw new ProviderCallError('INVALID_REQUEST', false);
  throw new ProviderCallError('REJECTED', false);
}
const msg = (i: PushSendInput) => ({ token: i.token, title: i.title, body: i.body, data: i.data, badge: i.badge, ttlSeconds: i.ttlSeconds, collapseId: i.collapseId });

const fixture: AdapterDef<PushPort> = {
  meta: adapterMeta('push', 'fixture', 'Deterministic push fixture', 'fixture', 'Accepts any non-silent push; tokens ending #decline are dead; #timeout #flaky #down #malformed scenarios'),
  build: () => { const gate = new ScenarioGate(); return {
    async send(i) { const sc = scenarioOf(i.token); gate.enter(sc, i.idempotencyKey); if (!i.title.trim() || !i.body.trim()) throw new ProviderCallError('INVALID_REQUEST'); return sc === 'decline' ? { accepted: false, invalidToken: true } : { accepted: true, providerRef: `fixture-${i.idempotencyKey.slice(0, 8)}` }; },
    health: async () => ({ ok: true }),
  }; },
};

/** FCM v1: OAuth2 JWT-bearer token from the service account, then POST /v1/projects/{id}/messages:send. `validate_only` is used for health (nothing is delivered). */
const fcm: AdapterDef<PushPort> = {
  meta: adapterMeta('push', 'fcm', 'Firebase Cloud Messaging HTTP v1', 'vendor', 'OAuth2 service-account JWT then POST /v1/projects/{project}/messages:send (Firebase docs); UNREGISTERED = dead token'),
  build: (c: BuildCtx) => {
    const s = new PushSender({ fcmServiceAccountJson: c.values.serviceAccountJson, fcmProjectId: c.values.projectId }, transportAsFetch(c.transport), c.now);
    return { async send(i) { return toResult(await s.sendFcm(msg(i))); }, async health() { const o = await s.sendFcm({ token: 'health-check-token', title: 'health', body: 'health', validateOnly: true }); return { ok: o.ok || !!o.invalidToken, code: o.ok || o.invalidToken ? undefined : (o.error ?? 'ERROR').slice(0, 40) }; } };
  },
};

const expo: AdapterDef<PushPort> = {
  meta: adapterMeta('push', 'expo', 'Expo push service', 'vendor', 'POST https://exp.host/--/api/v2/push/send, ticket status ok / error DeviceNotRegistered (Expo docs)'),
  build: (c) => {
    const s = new PushSender({ expoAccessToken: c.values.accessToken }, transportAsFetch(c.transport), c.now);
    return { async send(i) { return toResult(await s.sendExpo(msg(i))); }, async health() { return { ok: !!c.values.accessToken, code: c.values.accessToken ? undefined : 'NOT_CONFIGURED' }; } };
  },
};

const apns: AdapterDef<PushPort> = {
  meta: adapterMeta('push', 'apns', 'Apple Push Notification service', 'vendor', 'HTTP/2 POST /3/device/{token} with ES256 provider token (Apple docs); 410 / BadDeviceToken = dead token'),
  build: (c) => {
    const cfg = { keyP8: c.values.keyP8, keyId: c.values.keyId, teamId: c.values.teamId, bundleId: c.values.bundleId, production: c.mode === 'live' };
    const s = new ApnsSender(cfg, c.http2, c.now);
    return { async send(i) { if (!isApnsToken(i.token)) return { accepted: false, invalidToken: true }; return toResult(await s.send(msg(i))); }, async health() { const ok = !!cfg.keyP8 && !!cfg.keyId && !!cfg.teamId && !!cfg.bundleId; return { ok, code: ok ? undefined : 'NOT_CONFIGURED' }; } };
  },
};

export const pushFamily: FamilyDef<PushPort> = {
  family: 'push', channel: 'push', label: 'Push notifications', fixture, vendors: { fcm, expo, apns }, readOnly: ['health'],
  probe: (p) => p.send({ idempotencyKey: `probe-${Date.now()}`, token: 'probe-token', title: 'Kiorex test', body: 'Provider probe' }),
};
