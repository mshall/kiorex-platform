import type { InboundEvent } from './webhook';

/** Optional capability of an adapter whose vendor sends webhooks: verify the signature and return the vendor-neutral event, or throw ProviderCallError('BAD_SIGNATURE'). */
export interface WebhookCapable { parseWebhook(rawBody: string, headers: Record<string, unknown>): InboundEvent }
export const isWebhookCapable = (p: unknown): p is WebhookCapable => typeof (p as WebhookCapable)?.parseWebhook === 'function';
