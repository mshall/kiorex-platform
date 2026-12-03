import { randomUUID } from 'node:crypto';
import type { PrismaService } from '../prisma/prisma.service';

/** A browser Web Push subscription as the product sends it (contracts 1.40.0 `recipient.webPush`). */
export interface WebPushSubscription { subscriptionRef: string; endpoint: string; keys: { p256dh: string; auth: string } }
export interface WebPushResult { ok: boolean; id?: string; provider: string; error?: string; gone?: boolean }

/**
 * ADR-101 WEB_PUSH sender in the hub, SIMULATED ONLY. Behind the launch-locked flag kiorex.comms_web_push (the routing step treats the channel as unavailable
 * while it is off). There is no real sender: real Web Push needs a VAPID key pair in the secret store, the real-mode approval and an encrypted-payload
 * implementation (RFC 8291) that is not built. `WEB_PUSH_MODE` other than unset/`simulated` therefore refuses every send with REAL_MODE_NOT_APPROVED; it never
 * calls a push service.
 *
 * Simulated: one MessageLog row per subscription (channel WEB_PUSH, mode mock, status SENT), so the existing delivery simulation (SENT -> DELIVERED tick, ops
 * simulate) and the comms status sync work unchanged. The endpoint and keys are never stored or logged: the row keeps only the push service host, masked,
 * and the opaque subscriptionRef in `sub` (so a dead subscription can be reported back as deadSubscriptionRefs).
 * Fixture: an endpoint on host `gone.invalid` answers like a push service's 410 Gone (the subscription is dead).
 */
export class WebPushSender {
  readonly provider = 'web-push-simulated';
  constructor(private readonly prisma: PrismaService, private readonly env: Record<string, string | undefined> = process.env) {}

  mode(): 'simulated' | 'refused' {
    const m = (this.env.WEB_PUSH_MODE ?? '').trim().toLowerCase();
    return m === '' || m === 'simulated' ? 'simulated' : 'refused';
  }

  async send(i: { messageId: string; sub: WebPushSubscription; templateId: string; locale: string; title: string; body: string }): Promise<WebPushResult> {
    if (this.mode() !== 'simulated') return { ok: false, provider: this.provider, error: 'REAL_MODE_NOT_APPROVED' };
    const host = maskedHost(i.sub.endpoint);
    const gone = host === 'gone.invalid';
    const row = await this.prisma.messageLog.create({
      data: {
        messageId: i.messageId, channel: 'WEB_PUSH', direction: 'OUT', mode: 'mock', sub: i.sub.subscriptionRef, recipient: null, recipientMasked: `webpush:${host}`,
        templateId: i.templateId, locale: i.locale, body: i.body, status: gone ? 'FAILED' : 'SENT',
        ...(gone ? { error: 'SUBSCRIPTION_GONE', failedAt: new Date() } : { providerRef: `sim-webpush-${randomUUID()}`, sentAt: new Date() }),
      },
    });
    return gone ? { ok: false, id: row.id, provider: this.provider, error: 'SUBSCRIPTION_GONE', gone: true } : { ok: true, id: row.id, provider: this.provider };
  }
}

/** Host of the push service only (e.g. fcm.googleapis.com); never the path, which identifies the subscription. */
export function maskedHost(endpoint: string): string {
  try { return new URL(endpoint).host.toLowerCase(); } catch { return 'invalid'; }
}
